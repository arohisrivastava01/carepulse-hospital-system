import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { attachPrescriptionsToConsultations, getPatientProfileById } from '../db/queries.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('doctor'));

router.get('/overview', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const db = getDb();

  const doctor = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       WHERE d.id = ?`
    )
    .get(doctorId);

  const stats = {
    totalPatients: (
      db
        .prepare(
          `SELECT COUNT(DISTINCT p.id) AS cnt
           FROM patients p
           LEFT JOIN consultations c ON c.patient_id = p.id
           WHERE p.assigned_doctor_id = ? OR c.doctor_id = ?`
        )
        .get(doctorId, doctorId) as { cnt: number }
    ).cnt,
    scheduledConsultations: (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM consultations WHERE doctor_id = ? AND status = 'Scheduled'")
        .get(doctorId) as { cnt: number }
    ).cnt,
    completedConsultations: (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM consultations WHERE doctor_id = ? AND status = 'Completed'")
        .get(doctorId) as { cnt: number }
    ).cnt,
    admittedPatients: (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM admissions WHERE doctor_id = ? AND status = 'Admitted'")
        .get(doctorId) as { cnt: number }
    ).cnt,
  };

  res.json({ doctor, stats });
});

router.get('/patients', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const db = getDb();

  const patients = db
    .prepare(
      `SELECT DISTINCT p.id, p.mrn, p.age, p.gender, p.blood_group, p.allergies, p.medical_history,
              u.full_name, u.email, u.phone,
              a.id AS active_admission_id, a.admission_date, a.reason AS admission_reason,
              b.bed_number, r.ward_name, r.room_number, r.room_type
       FROM patients p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN consultations c ON c.patient_id = p.id
       LEFT JOIN admissions a ON a.patient_id = p.id AND a.status = 'Admitted'
       LEFT JOIN beds b ON b.id = a.bed_id
       LEFT JOIN rooms r ON r.id = b.room_id
       WHERE p.assigned_doctor_id = ? OR c.doctor_id = ? OR a.doctor_id = ?
       ORDER BY CASE WHEN a.id IS NOT NULL THEN 0 ELSE 1 END, u.full_name ASC`
    )
    .all(doctorId, doctorId, doctorId);

  res.json({ patients });
});

router.get('/patients/:patientId', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const patientId = Number(req.params.patientId);
  const db = getDb();

  // Verify doctor is assigned, has a consultation, or has an admission for this patient
  const access = db
    .prepare(
      `SELECT 1 FROM patients p
       LEFT JOIN consultations c ON c.patient_id = p.id
       LEFT JOIN admissions a ON a.patient_id = p.id
       WHERE p.id = ? AND (p.assigned_doctor_id = ? OR c.doctor_id = ? OR a.doctor_id = ?)
       LIMIT 1`
    )
    .get(patientId, doctorId, doctorId, doctorId);

  if (!access) {
    res.status(403).json({ error: 'You do not have access to this patient record.' });
    return;
  }

  const profile = getPatientProfileById(patientId);
  if (!profile) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const consultations = db
    .prepare(
      `SELECT c.*, du.full_name AS doctor_name, d.specialty AS doctor_specialty
       FROM consultations c
       JOIN doctors d ON d.id = c.doctor_id
       JOIN users du ON du.id = d.user_id
       WHERE c.patient_id = ?
       ORDER BY c.scheduled_at DESC`
    )
    .all(patientId) as Record<string, unknown>[];

  res.json({
    patient: profile,
    consultations: attachPrescriptionsToConsultations(consultations),
  });
});

router.get('/consultations', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const db = getDb();

  const consultations = db
    .prepare(
      `SELECT c.*,
              pu.full_name AS patient_name, p.mrn AS patient_mrn, p.age AS patient_age,
              p.gender AS patient_gender, p.blood_group AS patient_blood_group,
              pu.phone AS patient_phone, p.allergies AS patient_allergies,
              p.medical_history AS patient_medical_history,
              du.full_name AS doctor_name, d.specialty AS doctor_specialty,
              d.department AS doctor_department, d.qualification AS doctor_qualification,
              d.license_number AS doctor_license,
              a.id AS active_admission_id, b.bed_number, r.ward_name, r.room_number
       FROM consultations c
       JOIN patients p ON p.id = c.patient_id
       JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = c.doctor_id
       JOIN users du ON du.id = d.user_id
       LEFT JOIN admissions a ON a.patient_id = p.id AND a.status = 'Admitted'
       LEFT JOIN beds b ON b.id = a.bed_id
       LEFT JOIN rooms r ON r.id = b.room_id
       WHERE c.doctor_id = ?
       ORDER BY CASE c.status WHEN 'Scheduled' THEN 0 WHEN 'Completed' THEN 1 ELSE 2 END, c.scheduled_at DESC`
    )
    .all(doctorId) as Record<string, unknown>[];

  res.json({ consultations: attachPrescriptionsToConsultations(consultations) });
});

router.put('/consultations/:consultationId', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const consultationId = Number(req.params.consultationId);
  const { diagnosis, doctorNotes, advice, followUpDate, status } = req.body ?? {};

  const db = getDb();
  const existing = db
    .prepare('SELECT id, doctor_id FROM consultations WHERE id = ?')
    .get(consultationId) as { id: number; doctor_id: number } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Consultation not found.' });
    return;
  }
  if (existing.doctor_id !== doctorId) {
    res.status(403).json({ error: 'You can only update your own consultations.' });
    return;
  }

  const nextStatus =
    status === 'Scheduled' || status === 'Completed' || status === 'Cancelled' ? status : 'Completed';

  if (nextStatus === 'Completed' && (!diagnosis || !String(diagnosis).trim())) {
    res.status(400).json({ error: 'Diagnosis is required to mark a consultation as Completed.' });
    return;
  }

  db.prepare(
    `UPDATE consultations
     SET diagnosis = ?, doctor_notes = ?, advice = ?, follow_up_date = ?, status = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    diagnosis ? String(diagnosis).trim() : '',
    doctorNotes ? String(doctorNotes).trim() : '',
    advice ? String(advice).trim() : '',
    followUpDate ? String(followUpDate).trim() : '',
    nextStatus,
    consultationId
  );

  res.json({ message: 'Consultation clinical notes saved successfully.' });
});

router.post('/consultations/:consultationId/prescriptions', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const consultationId = Number(req.params.consultationId);
  const { medicineId, medicineName, dosage, frequency, duration, instructions } = req.body ?? {};

  const db = getDb();
  const consultation = db
    .prepare('SELECT id, doctor_id FROM consultations WHERE id = ?')
    .get(consultationId) as { id: number; doctor_id: number } | undefined;

  if (!consultation) {
    res.status(404).json({ error: 'Consultation not found.' });
    return;
  }
  if (consultation.doctor_id !== doctorId) {
    res.status(403).json({ error: 'You can only prescribe medicines for your own consultations.' });
    return;
  }

  if (!dosage || !frequency || !duration || (!medicineId && !medicineName)) {
    res.status(400).json({ error: 'Medicine name, dosage, frequency, and duration are required.' });
    return;
  }

  let resolvedMedId: number | null = null;
  let resolvedName = medicineName ? String(medicineName).trim() : '';
  let unitPrice = 0;
  let pharmacyAvailable = 0;

  if (medicineId) {
    const med = db
      .prepare('SELECT id, name, unit_price, stock_qty FROM medicines WHERE id = ?')
      .get(Number(medicineId)) as { id: number; name: string; unit_price: number; stock_qty: number } | undefined;
    if (!med) {
      res.status(404).json({ error: 'Selected pharmacy medicine not found.' });
      return;
    }
    resolvedMedId = med.id;
    resolvedName = resolvedName || med.name;
    unitPrice = med.unit_price;
    pharmacyAvailable = med.stock_qty > 0 ? 1 : 0;
  }

  const result = db
    .prepare(
      `INSERT INTO prescriptions
       (consultation_id, medicine_id, medicine_name, dosage, frequency, duration, instructions, pharmacy_available, unit_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      consultationId,
      resolvedMedId,
      resolvedName,
      String(dosage).trim(),
      String(frequency).trim(),
      String(duration).trim(),
      instructions ? String(instructions).trim() : '',
      pharmacyAvailable,
      unitPrice
    );

  const created = db
    .prepare(
      `SELECT pr.*, m.sku, m.generic_name, m.form, m.strength, m.stock_qty,
              COALESCE(m.unit_price, pr.unit_price) AS catalog_unit_price
       FROM prescriptions pr
       LEFT JOIN medicines m ON m.id = pr.medicine_id
       WHERE pr.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ prescription: created, message: 'Medicine prescribed and linked to consultation.' });
});

router.delete('/consultations/:consultationId/prescriptions/:prescriptionId', (req, res) => {
  const doctorId = req.auth!.doctorId!;
  const consultationId = Number(req.params.consultationId);
  const prescriptionId = Number(req.params.prescriptionId);

  const db = getDb();
  const row = db
    .prepare(
      `SELECT pr.id, c.doctor_id
       FROM prescriptions pr
       JOIN consultations c ON c.id = pr.consultation_id
       WHERE pr.id = ? AND pr.consultation_id = ?`
    )
    .get(prescriptionId, consultationId) as { id: number; doctor_id: number } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Prescription item not found.' });
    return;
  }
  if (row.doctor_id !== doctorId) {
    res.status(403).json({ error: 'Unauthorized to modify this prescription.' });
    return;
  }

  db.prepare('DELETE FROM prescriptions WHERE id = ?').run(prescriptionId);
  res.json({ message: 'Prescribed medicine removed.' });
});

export default router;
