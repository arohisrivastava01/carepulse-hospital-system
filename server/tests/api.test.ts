import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';

process.env.CAREPULSE_DB_PATH = ':memory:';

const { createApp } = await import('../src/app.js');
const { initSchema } = await import('../src/db/schema.js');
const { resetAndSeed } = await import('../src/db/seed.js');
const { closeDb, getDb } = await import('../src/db/connection.js');

let server: http.Server;
let baseUrl: string;

async function api(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = await res.json();
  return { status: res.status, data };
}

describe('CarePulse API & RBAC', () => {
  before(async () => {
    initSchema();
    resetAndSeed();
    const app = createApp();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test port');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    closeDb();
  });

  it('enforces role-based access control across patient, doctor, and admin', async () => {
    const patLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'patient@carepulse.org', password: 'Patient@123' }),
    });
    assert.equal(patLogin.status, 200);
    const patToken = patLogin.data.token as string;

    // Patient cannot access doctor or admin endpoints
    const patToDoc = await api('/api/doctor/patients', {}, patToken);
    assert.equal(patToDoc.status, 403);
    const patToAdmin = await api('/api/admin/rooms', {}, patToken);
    assert.equal(patToAdmin.status, 403);

    // Doctor cannot access admin endpoints
    const docLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'dr.meera@carepulse.org', password: 'Doctor@123' }),
    });
    assert.equal(docLogin.status, 200);
    const docToAdmin = await api('/api/admin/rooms', {}, docLogin.data.token);
    assert.equal(docToAdmin.status, 403);
  });

  it('allows doctor to log consultation and prescribe medicine, then patient purchases with receipt', async () => {
    const docLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'dr.meera@carepulse.org', password: 'Doctor@123' }),
    });
    const docToken = docLogin.data.token as string;

    const queue = await api('/api/doctor/consultations', {}, docToken);
    assert.equal(queue.status, 200);
    const scheduled = queue.data.consultations.find((c: { status: string }) => c.status === 'Scheduled');
    assert.ok(scheduled, 'Expected a scheduled consultation in doctor queue');

    // Doctor updates diagnosis & notes
    const updateRes = await api(
      `/api/doctor/consultations/${scheduled.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          diagnosis: 'Tension Headache with Mild Stress',
          doctorNotes: 'Vitals stable. Avoid caffeine late evening.',
          advice: 'Hydrate well and rest.',
          followUpDate: '2026-12-30',
          status: 'Completed',
        }),
      },
      docToken
    );
    assert.equal(updateRes.status, 200);

    // Doctor prescribes medicine from catalog
    const medsRes = await api('/api/pharmacy/medicines', {}, docToken);
    const med = medsRes.data.medicines[0];
    const rxRes = await api(
      `/api/doctor/consultations/${scheduled.id}/prescriptions`,
      {
        method: 'POST',
        body: JSON.stringify({
          medicineId: med.id,
          dosage: '1 Tablet',
          frequency: 'Once daily',
          duration: '10 Days',
          instructions: 'After lunch',
        }),
      },
      docToken
    );
    assert.equal(rxRes.status, 201);

    // Patient logs in and orders prescribed medicine
    const patLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'patient@carepulse.org', password: 'Patient@123' }),
    });
    const patToken = patLogin.data.token as string;

    const patConsults = await api('/api/patient/consultations', {}, patToken);
    assert.ok(patConsults.data.consultations.length >= 2);

    const foreignPrescription = getDb()
      .prepare(
        `SELECT p.id
         FROM prescriptions p
         JOIN consultations c ON c.id = p.consultation_id
         JOIN patients patient ON patient.id = c.patient_id
         JOIN users u ON u.id = patient.user_id
         WHERE u.email != ?
         LIMIT 1`
      )
      .get('patient@carepulse.org') as { id: number } | undefined;
    assert.ok(foreignPrescription, 'Expected a prescription owned by another patient');

    const rejectedOrder = await api(
      '/api/pharmacy/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          consultationId: patConsults.data.consultations[0].id,
          items: [{ medicineId: med.id, prescriptionId: foreignPrescription.id, quantity: 1 }],
          paymentMode: 'UPI',
          paymentDetails: 'aarav@upi',
          deliveryAddress: '42 Residency Road, Bengaluru',
        }),
      },
      patToken
    );
    assert.equal(rejectedOrder.status, 403);

    const invalidUpiOrder = await api(
      '/api/pharmacy/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          items: [{ medicineId: med.id, quantity: 1 }],
          paymentMode: 'UPI',
          paymentDetails: 'aarav',
          deliveryAddress: '42 Residency Road, Bengaluru',
        }),
      },
      patToken
    );
    assert.equal(invalidUpiOrder.status, 400);

    const rawCardOrder = await api(
      '/api/pharmacy/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          items: [{ medicineId: med.id, quantity: 1 }],
          paymentMode: 'Card',
          paymentDetails: '4111111111111111',
          deliveryAddress: '42 Residency Road, Bengaluru',
        }),
      },
      patToken
    );
    assert.equal(rawCardOrder.status, 400);

    const orderRes = await api(
      '/api/pharmacy/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          consultationId: patConsults.data.consultations[0].id,
          items: [{ medicineId: med.id, quantity: 2 }],
          paymentMode: 'UPI',
          paymentDetails: 'aarav@upi',
          deliveryAddress: '42 Residency Road, Bengaluru',
        }),
      },
      patToken
    );
    assert.equal(orderRes.status, 201);
    assert.ok(orderRes.data.order.receipt_number.startsWith('RCPT-'));
    assert.ok(orderRes.data.order.transaction_id.startsWith('TXN-UPI-'));
    assert.equal(orderRes.data.order.items.length, 1);

    for (const [mode, details, prefix] of [
      ['Card', 'Card ending 8841', 'CRD'],
      ['Net Banking', 'HDFC NetBanking', 'NBK'],
    ] as const) {
      const modeOrder = await api(
        '/api/pharmacy/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            items: [{ medicineId: med.id, quantity: 1 }],
            paymentMode: mode,
            paymentDetails: details,
            deliveryAddress: '42 Residency Road, Bengaluru',
          }),
        },
        patToken
      );
      assert.equal(modeOrder.status, 201);
      assert.ok(modeOrder.data.order.transaction_id.startsWith(`TXN-${prefix}-`));
    }
  });

  it('allows admin to allot a bed to an outpatient and discharge to release bed', async () => {
    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@carepulse.org', password: 'Admin@123' }),
    });
    const adminToken = adminLogin.data.token as string;

    const roomsRes = await api('/api/admin/rooms', {}, adminToken);
    const patientsRes = await api('/api/admin/patients', {}, adminToken);
    const doctorsRes = await api('/api/admin/doctors', {}, adminToken);

    const availableBed = roomsRes.data.rooms
      .flatMap((r: { beds: { id: number; status: string }[] }) => r.beds)
      .find((b: { status: string }) => b.status === 'Available');
    const outpatient = patientsRes.data.patients.find(
      (p: { active_admission_id: number | null }) => !p.active_admission_id
    );
    const doctor = doctorsRes.data.doctors[0];

    assert.ok(availableBed && outpatient && doctor);

    const admitRes = await api(
      '/api/admin/admissions',
      {
        method: 'POST',
        body: JSON.stringify({
          patientId: outpatient.id,
          bedId: availableBed.id,
          doctorId: doctor.id,
          reason: 'Observation for acute migraine',
        }),
      },
      adminToken
    );
    assert.equal(admitRes.status, 201);

    const dischargeRes = await api(
      `/api/admin/admissions/${admitRes.data.admissionId}/discharge`,
      { method: 'POST', body: JSON.stringify({ notes: 'Discharged in stable condition' }) },
      adminToken
    );
    assert.equal(dischargeRes.status, 200);
  });
});
