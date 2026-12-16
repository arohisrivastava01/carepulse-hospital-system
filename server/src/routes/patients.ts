import { Router } from 'express';
import { getDb } from '../db/connection.js';
import {
  attachPrescriptionsToConsultations,
  getOrdersWithItemsAndReceipts,
  getPatientProfileById,
} from '../db/queries.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('patient'));

router.get('/profile', (req, res) => {
  const patientId = req.auth!.patientId;
  if (!patientId) {
    res.status(404).json({ error: 'Patient profile not found.' });
    return;
  }

  const profile = getPatientProfileById(patientId);
  if (!profile) {
    res.status(404).json({ error: 'Patient profile not found.' });
    return;
  }

  res.json({ profile });
});

router.put('/profile', (req, res) => {
  const patientId = req.auth!.patientId!;
  const { phone, address, emergencyContactName, emergencyContactPhone, allergies } = req.body ?? {};

  if (!phone || !address || !emergencyContactName || !emergencyContactPhone) {
    res.status(400).json({ error: 'Phone, address, and emergency contact details are required.' });
    return;
  }

  const db = getDb();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(String(phone).trim(), req.auth!.userId);
    db.prepare(
      `UPDATE patients
       SET address = ?, emergency_contact_name = ?, emergency_contact_phone = ?, allergies = ?
       WHERE id = ?`
    ).run(
      String(address).trim(),
      String(emergencyContactName).trim(),
      String(emergencyContactPhone).trim(),
      allergies ? String(allergies).trim() : 'None reported',
      patientId
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const profile = getPatientProfileById(patientId);
  res.json({ profile, message: 'Patient profile updated successfully.' });
});

router.get('/consultations', (req, res) => {
  const patientId = req.auth!.patientId!;
  const db = getDb();

  const consultations = db
    .prepare(
      `SELECT c.*,
              du.full_name AS doctor_name, d.employee_code AS doctor_code,
              d.specialty AS doctor_specialty, d.department AS doctor_department,
              d.qualification AS doctor_qualification, d.license_number AS doctor_license,
              pu.full_name AS patient_name, p.mrn AS patient_mrn, p.age AS patient_age,
              p.gender AS patient_gender, p.blood_group AS patient_blood_group,
              pu.phone AS patient_phone, p.allergies AS patient_allergies
       FROM consultations c
       JOIN doctors d ON d.id = c.doctor_id
       JOIN users du ON du.id = d.user_id
       JOIN patients p ON p.id = c.patient_id
       JOIN users pu ON pu.id = p.user_id
       WHERE c.patient_id = ?
       ORDER BY c.scheduled_at DESC`
    )
    .all(patientId) as Record<string, unknown>[];

  res.json({ consultations: attachPrescriptionsToConsultations(consultations) });
});

router.post('/consultations', (req, res) => {
  const patientId = req.auth!.patientId!;
  const { doctorId, scheduledAt, consultationType, chiefComplaint } = req.body ?? {};

  if (!doctorId || !scheduledAt || !chiefComplaint) {
    res.status(400).json({ error: 'Doctor, date/time, and chief complaint are required.' });
    return;
  }

  const db = getDb();
  const doc = db.prepare('SELECT id FROM doctors WHERE id = ? AND available = 1').get(Number(doctorId));
  if (!doc) {
    res.status(404).json({ error: 'Selected doctor is not available.' });
    return;
  }

  const type = consultationType === 'In-Person' ? 'In-Person' : 'Online Video';
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM consultations').get() as { cnt: number };
  const code = `CONS-2026-${101 + countRow.cnt + Math.floor(Math.random() * 50)}`;

  const result = db
    .prepare(
      `INSERT INTO consultations
       (consultation_code, patient_id, doctor_id, scheduled_at, consultation_type, status, chief_complaint)
       VALUES (?, ?, ?, ?, ?, 'Scheduled', ?)`
    )
    .run(code, patientId, Number(doctorId), String(scheduledAt).trim(), type, String(chiefComplaint).trim());

  res.status(201).json({
    consultationId: Number(result.lastInsertRowid),
    consultationCode: code,
    message: 'Consultation booked successfully.',
  });
});

router.get('/orders', (req, res) => {
  const patientId = req.auth!.patientId!;
  const orders = getOrdersWithItemsAndReceipts('WHERE o.patient_id = ?', [patientId]);
  res.json({ orders });
});

router.get('/receipts/:receiptId', (req, res) => {
  const patientId = req.auth!.patientId!;
  const receiptId = Number(req.params.receiptId);
  const orders = getOrdersWithItemsAndReceipts('WHERE r.id = ? AND o.patient_id = ?', [receiptId, patientId]);
  if (orders.length === 0) {
    res.status(404).json({ error: 'Payment receipt not found.' });
    return;
  }
  res.json({ receipt: orders[0] });
});

export default router;
