import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db/connection.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import type { AuthPayload, UserRole } from '../types/index.js';

const router = Router();

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  role: UserRole;
  full_name: string;
  phone: string;
}

router.get('/doctors-public', (_req, res) => {
  const db = getDb();
  const doctors = db
    .prepare(
      `SELECT d.id, d.employee_code, d.specialty, d.department, d.qualification, d.consultation_fee, d.available, u.full_name
       FROM doctors d
       JOIN users u ON u.id = d.user_id
       WHERE d.available = 1
       ORDER BY u.full_name ASC`
    )
    .all();
  res.json({ doctors });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, email, password_hash, role, full_name, phone FROM users WHERE lower(email) = lower(?)')
    .get(email.trim()) as UserRow | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  let patientId: number | undefined;
  let doctorId: number | undefined;

  if (user.role === 'patient') {
    const p = db.prepare('SELECT id FROM patients WHERE user_id = ?').get(user.id) as { id: number } | undefined;
    patientId = p?.id;
  } else if (user.role === 'doctor') {
    const d = db.prepare('SELECT id FROM doctors WHERE user_id = ?').get(user.id) as { id: number } | undefined;
    doctorId = d?.id;
  }

  const payload: AuthPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name,
    patientId,
    doctorId,
  };

  const token = signToken(payload);
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
      phone: user.phone,
      patientId,
      doctorId,
    },
  });
});

router.post('/register', (req, res) => {
  const {
    fullName,
    email,
    password,
    phone,
    age,
    gender,
    bloodGroup,
    address,
    emergencyContactName,
    emergencyContactPhone,
    allergies,
    medicalHistory,
    assignedDoctorId,
  } = req.body ?? {};

  if (!fullName || !email || !password || !phone || !age || !gender || !bloodGroup || !address || !emergencyContactName || !emergencyContactPhone) {
    res.status(400).json({ error: 'Please complete all required patient registration fields.' });
    return;
  }

  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const parsedAge = Number(age);
  if (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 125) {
    res.status(400).json({ error: 'Age must be a valid whole number between 0 and 125.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .get(String(email).trim());
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  let doctorIdToAssign: number | null = assignedDoctorId ? Number(assignedDoctorId) : null;
  if (!doctorIdToAssign) {
    const firstDoc = db.prepare('SELECT id FROM doctors WHERE available = 1 ORDER BY id ASC LIMIT 1').get() as
      | { id: number }
      | undefined;
    doctorIdToAssign = firstDoc?.id ?? null;
  } else {
    const docExists = db.prepare('SELECT id FROM doctors WHERE id = ?').get(doctorIdToAssign);
    if (!docExists) {
      res.status(400).json({ error: 'Selected primary doctor was not found.' });
      return;
    }
  }

  const passwordHash = bcrypt.hashSync(password, 10);

  db.exec('BEGIN');
  try {
    const userResult = db
      .prepare('INSERT INTO users (email, password_hash, role, full_name, phone) VALUES (?, ?, ?, ?, ?)')
      .run(String(email).trim().toLowerCase(), passwordHash, 'patient', String(fullName).trim(), String(phone).trim());

    const userId = Number(userResult.lastInsertRowid);
    const mrn = `CP-PAT-${1000 + userId}`;

    const patientResult = db
      .prepare(
        `INSERT INTO patients
         (user_id, mrn, age, gender, blood_group, address, emergency_contact_name, emergency_contact_phone, allergies, medical_history, assigned_doctor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        mrn,
        parsedAge,
        String(gender).trim(),
        String(bloodGroup).trim(),
        String(address).trim(),
        String(emergencyContactName).trim(),
        String(emergencyContactPhone).trim(),
        allergies ? String(allergies).trim() : 'None reported',
        medicalHistory ? String(medicalHistory).trim() : 'No significant prior history',
        doctorIdToAssign
      );

    db.exec('COMMIT');

    const patientId = Number(patientResult.lastInsertRowid);
    const payload: AuthPayload = {
      userId,
      email: String(email).trim().toLowerCase(),
      role: 'patient',
      fullName: String(fullName).trim(),
      patientId,
    };

    const token = signToken(payload);
    res.status(201).json({
      token,
      user: {
        id: userId,
        email: payload.email,
        role: 'patient',
        fullName: payload.fullName,
        phone: String(phone).trim(),
        patientId,
      },
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, email, role, full_name, phone, created_at FROM users WHERE id = ?')
    .get(req.auth!.userId) as
    | { id: number; email: string; role: UserRole; full_name: string; phone: string; created_at: string }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
      phone: user.phone,
      patientId: req.auth!.patientId,
      doctorId: req.auth!.doctorId,
    },
  });
});

export default router;
