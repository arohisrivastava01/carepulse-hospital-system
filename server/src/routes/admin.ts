import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db/connection.js';
import { getOrdersWithItemsAndReceipts } from '../db/queries.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', (_req, res) => {
  const db = getDb();

  const bedStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
         SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) AS occupied,
         SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenance
       FROM beds`
    )
    .get();

  const counts = {
    patients: (db.prepare('SELECT COUNT(*) AS cnt FROM patients').get() as { cnt: number }).cnt,
    doctors: (db.prepare('SELECT COUNT(*) AS cnt FROM doctors').get() as { cnt: number }).cnt,
    activeAdmissions: (
      db.prepare("SELECT COUNT(*) AS cnt FROM admissions WHERE status = 'Admitted'").get() as { cnt: number }
    ).cnt,
    totalConsultations: (db.prepare('SELECT COUNT(*) AS cnt FROM consultations').get() as { cnt: number }).cnt,
    pharmacyOrders: (db.prepare('SELECT COUNT(*) AS cnt FROM pharmacy_orders').get() as { cnt: number }).cnt,
    pharmacyRevenue: (
      db.prepare('SELECT COALESCE(SUM(amount_paid), 0) AS total FROM payment_receipts').get() as { total: number }
    ).total,
  };

  res.json({ bedStats, counts });
});

router.get('/rooms', (_req, res) => {
  const db = getDb();

  const rooms = db.prepare('SELECT * FROM rooms ORDER BY floor ASC, room_number ASC').all() as Record<
    string,
    unknown
  >[];

  const bedsStmt = db.prepare(
    `SELECT b.*,
            a.id AS admission_id, a.admission_date, a.reason AS admission_reason, a.notes AS admission_notes,
            p.id AS patient_id, p.mrn AS patient_mrn, pu.full_name AS patient_name, pu.phone AS patient_phone,
            d.id AS doctor_id, du.full_name AS doctor_name, d.specialty AS doctor_specialty
     FROM beds b
     LEFT JOIN admissions a ON a.bed_id = b.id AND a.status = 'Admitted'
     LEFT JOIN patients p ON p.id = a.patient_id
     LEFT JOIN users pu ON pu.id = p.user_id
     LEFT JOIN doctors d ON d.id = a.doctor_id
     LEFT JOIN users du ON du.id = d.user_id
     WHERE b.room_id = ?
     ORDER BY b.bed_number ASC`
  );

  const enrichedRooms = rooms.map((room) => ({
    ...room,
    beds: bedsStmt.all(room.id as number),
  }));

  res.json({ rooms: enrichedRooms });
});

router.post('/rooms', (req, res) => {
  const { wardName, roomNumber, roomType, floor, dailyRate, bedCount } = req.body ?? {};
  if (!wardName || !roomNumber || !roomType || !floor || !dailyRate) {
    res.status(400).json({ error: 'Ward name, room number, type, floor, and daily rate are required.' });
    return;
  }

  const validTypes = ['General', 'Semi-Private', 'Private', 'ICU'];
  if (!validTypes.includes(roomType)) {
    res.status(400).json({ error: 'Invalid room type.' });
    return;
  }

  const bedsToCreate = Math.max(1, Math.min(8, Number(bedCount) || 1));
  const db = getDb();
  const exists = db.prepare('SELECT id FROM rooms WHERE room_number = ?').get(String(roomNumber).trim());
  if (exists) {
    res.status(409).json({ error: `Room ${roomNumber} already exists.` });
    return;
  }

  db.exec('BEGIN');
  try {
    const roomRes = db
      .prepare('INSERT INTO rooms (ward_name, room_number, room_type, floor, daily_rate) VALUES (?, ?, ?, ?, ?)')
      .run(String(wardName).trim(), String(roomNumber).trim(), roomType, Number(floor), Number(dailyRate));
    const roomId = Number(roomRes.lastInsertRowid);

    const bedStmt = db.prepare("INSERT INTO beds (room_id, bed_number, status) VALUES (?, ?, 'Available')");
    for (let i = 1; i <= bedsToCreate; i++) {
      bedStmt.run(roomId, `B${i}`);
    }
    db.exec('COMMIT');

    res.status(201).json({ roomId, message: `Room ${roomNumber} created with ${bedsToCreate} bed(s).` });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

router.patch('/beds/:bedId/status', (req, res) => {
  const bedId = Number(req.params.bedId);
  const { status } = req.body ?? {};

  if (status !== 'Available' && status !== 'Maintenance') {
    res.status(400).json({ error: 'Bed status can only be toggled between Available and Maintenance.' });
    return;
  }

  const db = getDb();
  const bed = db.prepare('SELECT id, status FROM beds WHERE id = ?').get(bedId) as
    | { id: number; status: string }
    | undefined;
  if (!bed) {
    res.status(404).json({ error: 'Bed not found.' });
    return;
  }

  if (bed.status === 'Occupied') {
    res.status(400).json({ error: 'Cannot change status of an occupied bed. Discharge the patient first.' });
    return;
  }

  db.prepare('UPDATE beds SET status = ? WHERE id = ?').run(status, bedId);
  res.json({ message: `Bed marked as ${status}.` });
});

router.post('/admissions', (req, res) => {
  const { patientId, bedId, doctorId, admissionDate, reason, notes } = req.body ?? {};

  if (!patientId || !bedId || !doctorId || !reason) {
    res.status(400).json({ error: 'Patient, bed, allotted doctor, and admission reason are required.' });
    return;
  }

  const db = getDb();
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(Number(patientId));
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const alreadyAdmitted = db
    .prepare("SELECT id FROM admissions WHERE patient_id = ? AND status = 'Admitted'")
    .get(Number(patientId));
  if (alreadyAdmitted) {
    res.status(409).json({ error: 'This patient already has an active bed admission.' });
    return;
  }

  const bed = db.prepare('SELECT id, status FROM beds WHERE id = ?').get(Number(bedId)) as
    | { id: number; status: string }
    | undefined;
  if (!bed) {
    res.status(404).json({ error: 'Selected bed not found.' });
    return;
  }
  if (bed.status !== 'Available') {
    res.status(400).json({ error: `Bed is currently ${bed.status} and cannot be allotted.` });
    return;
  }

  const doctor = db.prepare('SELECT id FROM doctors WHERE id = ?').get(Number(doctorId));
  if (!doctor) {
    res.status(404).json({ error: 'Selected doctor not found.' });
    return;
  }

  const effectiveDate =
    admissionDate && String(admissionDate).trim()
      ? String(admissionDate).trim()
      : new Date().toISOString().slice(0, 19).replace('T', ' ');

  db.exec('BEGIN');
  try {
    const admRes = db
      .prepare(
        `INSERT INTO admissions (patient_id, bed_id, doctor_id, admission_date, status, reason, notes)
         VALUES (?, ?, ?, ?, 'Admitted', ?, ?)`
      )
      .run(
        Number(patientId),
        Number(bedId),
        Number(doctorId),
        effectiveDate,
        String(reason).trim(),
        notes ? String(notes).trim() : ''
      );

    db.prepare("UPDATE beds SET status = 'Occupied' WHERE id = ?").run(Number(bedId));
    db.exec('COMMIT');

    res.status(201).json({
      admissionId: Number(admRes.lastInsertRowid),
      message: 'Patient admitted and bed allotted successfully.',
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

router.post('/admissions/:admissionId/discharge', (req, res) => {
  const admissionId = Number(req.params.admissionId);
  const { notes } = req.body ?? {};
  const db = getDb();

  const admission = db
    .prepare('SELECT id, bed_id, status FROM admissions WHERE id = ?')
    .get(admissionId) as { id: number; bed_id: number; status: string } | undefined;

  if (!admission) {
    res.status(404).json({ error: 'Admission record not found.' });
    return;
  }
  if (admission.status === 'Discharged') {
    res.status(400).json({ error: 'Patient is already discharged.' });
    return;
  }

  const dischargeDate = new Date().toISOString().slice(0, 19).replace('T', ' ');

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE admissions
       SET status = 'Discharged', discharge_date = ?, notes = CASE WHEN ? != '' THEN ? ELSE notes END
       WHERE id = ?`
    ).run(dischargeDate, notes ? String(notes).trim() : '', notes ? String(notes).trim() : '', admissionId);

    db.prepare("UPDATE beds SET status = 'Available' WHERE id = ?").run(admission.bed_id);
    db.exec('COMMIT');

    res.json({ message: 'Patient discharged and bed released back to Available.' });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

router.get('/doctors', (_req, res) => {
  const db = getDb();
  const doctors = db
    .prepare(
      `SELECT d.*, u.full_name, u.email, u.phone,
              (SELECT COUNT(*) FROM admissions a WHERE a.doctor_id = d.id AND a.status = 'Admitted') AS active_admissions,
              (SELECT COUNT(*) FROM consultations c WHERE c.doctor_id = d.id AND c.status = 'Scheduled') AS upcoming_consultations
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       ORDER BY u.full_name ASC`
    )
    .all();

  res.json({ doctors });
});

router.post('/doctors', (req, res) => {
  const { fullName, email, password, phone, specialty, department, qualification, licenseNumber, consultationFee } =
    req.body ?? {};

  if (!fullName || !email || !password || !phone || !specialty || !department || !qualification || !licenseNumber) {
    res.status(400).json({ error: 'All doctor profile fields are required.' });
    return;
  }

  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(String(email).trim());
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = bcrypt.hashSync(String(password), 10);

  db.exec('BEGIN');
  try {
    const userRes = db
      .prepare('INSERT INTO users (email, password_hash, role, full_name, phone) VALUES (?, ?, ?, ?, ?)')
      .run(
        String(email).trim().toLowerCase(),
        passwordHash,
        'doctor',
        String(fullName).trim(),
        String(phone).trim()
      );
    const userId = Number(userRes.lastInsertRowid);
    const empCode = `CP-DOC-${200 + userId}`;

    const docRes = db
      .prepare(
        `INSERT INTO doctors (user_id, employee_code, specialty, department, qualification, license_number, consultation_fee, available)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        userId,
        empCode,
        String(specialty).trim(),
        String(department).trim(),
        String(qualification).trim(),
        String(licenseNumber).trim(),
        Number(consultationFee) || 600
      );

    db.exec('COMMIT');
    res.status(201).json({ doctorId: Number(docRes.lastInsertRowid), employeeCode: empCode, message: 'Doctor added.' });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

router.get('/patients', (_req, res) => {
  const db = getDb();
  const patients = db
    .prepare(
      `SELECT p.*, u.full_name, u.email, u.phone,
              du.full_name AS assigned_doctor_name,
              a.id AS active_admission_id, a.admission_date,
              b.bed_number, r.ward_name, r.room_number
       FROM patients p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN doctors d ON d.id = p.assigned_doctor_id
       LEFT JOIN users du ON du.id = d.user_id
       LEFT JOIN admissions a ON a.patient_id = p.id AND a.status = 'Admitted'
       LEFT JOIN beds b ON b.id = a.bed_id
       LEFT JOIN rooms r ON r.id = b.room_id
       ORDER BY p.id ASC`
    )
    .all();

  res.json({ patients });
});

router.get('/consultations', (_req, res) => {
  const db = getDb();
  const consultations = db
    .prepare(
      `SELECT c.*,
              pu.full_name AS patient_name, p.mrn AS patient_mrn,
              du.full_name AS doctor_name, d.specialty AS doctor_specialty,
              (SELECT COUNT(*) FROM prescriptions pr WHERE pr.consultation_id = c.id) AS medicine_count
       FROM consultations c
       JOIN patients p ON p.id = c.patient_id
       JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = c.doctor_id
       JOIN users du ON du.id = d.user_id
       ORDER BY c.scheduled_at DESC`
    )
    .all();

  res.json({ consultations });
});

router.get('/orders', (_req, res) => {
  const orders = getOrdersWithItemsAndReceipts();
  res.json({ orders });
});

export default router;
