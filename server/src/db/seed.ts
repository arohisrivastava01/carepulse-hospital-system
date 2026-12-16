import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getDb, closeDb } from './connection.js';
import { initSchema } from './schema.js';

export function seedIfEmpty(): void {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (row.cnt > 0) return;

  seedData();
}

export function resetAndSeed(): void {
  const db = getDb();
  db.exec(`
    DELETE FROM payment_receipts;
    DELETE FROM pharmacy_order_items;
    DELETE FROM pharmacy_orders;
    DELETE FROM prescriptions;
    DELETE FROM consultations;
    DELETE FROM admissions;
    DELETE FROM beds;
    DELETE FROM rooms;
    DELETE FROM medicines;
    DELETE FROM patients;
    DELETE FROM doctors;
    DELETE FROM users;
  `);
  seedData();
}

function seedData(): void {
  const db = getDb();

  const patientHash = bcrypt.hashSync('Patient@123', 10);
  const doctorHash = bcrypt.hashSync('Doctor@123', 10);
  const adminHash = bcrypt.hashSync('Admin@123', 10);

  const insertUser = db.prepare(
    'INSERT INTO users (email, password_hash, role, full_name, phone) VALUES (?, ?, ?, ?, ?)'
  );
  const insertDoctor = db.prepare(
    'INSERT INTO doctors (user_id, employee_code, specialty, department, qualification, license_number, consultation_fee, available) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertPatient = db.prepare(
    'INSERT INTO patients (user_id, mrn, age, gender, blood_group, address, emergency_contact_name, emergency_contact_phone, allergies, medical_history, assigned_doctor_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  // 1. Admin
  insertUser.run('admin@carepulse.org', adminHash, 'admin', 'Vikramaditya Rao', '+91-98100-10001');

  // 2. Doctors
  const d1User = insertUser.run('dr.meera@carepulse.org', doctorHash, 'doctor', 'Dr. Meera Nair', '+91-98100-20001');
  const d2User = insertUser.run('dr.arjun@carepulse.org', doctorHash, 'doctor', 'Dr. Arjun Deshmukh', '+91-98100-20002');
  const d3User = insertUser.run('dr.priya@carepulse.org', doctorHash, 'doctor', 'Dr. Priya Kapoor', '+91-98100-20003');

  const d1 = insertDoctor.run(
    Number(d1User.lastInsertRowid),
    'CP-DOC-201',
    'Cardiology',
    'Cardiac Sciences',
    'MD, DM (Cardiology)',
    'MCI-CARD-44821',
    800,
    1
  );
  const d2 = insertDoctor.run(
    Number(d2User.lastInsertRowid),
    'CP-DOC-202',
    'Internal Medicine',
    'General Medicine',
    'MBBS, MD (Medicine)',
    'MCI-MED-38192',
    600,
    1
  );
  const d3 = insertDoctor.run(
    Number(d3User.lastInsertRowid),
    'CP-DOC-203',
    'Pulmonology',
    'Respiratory Care',
    'MD, DNB (Pulmonary)',
    'MCI-PUL-51204',
    700,
    1
  );

  const doc1Id = Number(d1.lastInsertRowid);
  const doc2Id = Number(d2.lastInsertRowid);
  const doc3Id = Number(d3.lastInsertRowid);

  // 3. Patients
  const p1User = insertUser.run('patient@carepulse.org', patientHash, 'patient', 'Aarav Sharma', '+91-98200-30001');
  const p2User = insertUser.run('ananya.verma@carepulse.org', patientHash, 'patient', 'Ananya Verma', '+91-98200-30002');
  const p3User = insertUser.run('rohan.iyer@carepulse.org', patientHash, 'patient', 'Rohan Iyer', '+91-98200-30003');
  const p4User = insertUser.run('kavya.menon@carepulse.org', patientHash, 'patient', 'Kavya Menon', '+91-98200-30004');

  const p1 = insertPatient.run(
    Number(p1User.lastInsertRowid),
    'CP-PAT-1001',
    34,
    'Male',
    'O+',
    '42 Residency Road, Indiranagar, Bengaluru 560038',
    'Neha Sharma (Spouse)',
    '+91-98200-99001',
    'Penicillin (Rash), Dust Mites',
    'Mild Essential Hypertension (2023), Seasonal Allergic Bronchitis',
    doc1Id
  );
  const p2 = insertPatient.run(
    Number(p2User.lastInsertRowid),
    'CP-PAT-1002',
    28,
    'Female',
    'A+',
    '18 Park Street, Koramangala, Bengaluru 560034',
    'Rajesh Verma (Father)',
    '+91-98200-99002',
    'Sulfonamides',
    'Subclinical Hypothyroidism (managed on Levothyroxine)',
    doc2Id
  );
  const p3 = insertPatient.run(
    Number(p3User.lastInsertRowid),
    'CP-PAT-1003',
    52,
    'Male',
    'B+',
    '704 Lotus Towers, Powai, Mumbai 400076',
    'Lakshmi Iyer (Spouse)',
    '+91-98200-99003',
    'None reported',
    'Type 2 Diabetes Mellitus (2019), Moderate COPD',
    doc3Id
  );
  const p4 = insertPatient.run(
    Number(p4User.lastInsertRowid),
    'CP-PAT-1004',
    41,
    'Female',
    'AB+',
    '9B MG Road, Ernakulam, Kochi 682016',
    'Suresh Menon (Brother)',
    '+91-98200-99004',
    'Aspirin (Gastric irritation)',
    'Chronic Migraine without aura',
    doc1Id
  );

  const pat1Id = Number(p1.lastInsertRowid);
  const pat2Id = Number(p2.lastInsertRowid);
  const pat3Id = Number(p3.lastInsertRowid);
  const pat4Id = Number(p4.lastInsertRowid);

  // 4. Rooms & Beds
  const insertRoom = db.prepare(
    'INSERT INTO rooms (ward_name, room_number, room_type, floor, daily_rate) VALUES (?, ?, ?, ?, ?)'
  );
  const insertBed = db.prepare('INSERT INTO beds (room_id, bed_number, status) VALUES (?, ?, ?)');

  const r1 = Number(insertRoom.run('Cardiology ICU', 'ICU-101', 'ICU', 1, 8500).lastInsertRowid);
  const r2 = Number(insertRoom.run('Cardiology ICU', 'ICU-102', 'ICU', 1, 8500).lastInsertRowid);
  const r3 = Number(insertRoom.run('General Ward A', 'GEN-201', 'General', 2, 2200).lastInsertRowid);
  const r4 = Number(insertRoom.run('Semi-Private Wing', 'SEM-204', 'Semi-Private', 2, 4200).lastInsertRowid);
  const r5 = Number(insertRoom.run('Private Suite', 'PVT-301', 'Private', 3, 6800).lastInsertRowid);
  const r6 = Number(insertRoom.run('Private Suite', 'PVT-302', 'Private', 3, 6800).lastInsertRowid);

  const b1 = Number(insertBed.run(r1, 'B1', 'Occupied').lastInsertRowid);
  insertBed.run(r1, 'B2', 'Available');
  insertBed.run(r2, 'B1', 'Available');
  insertBed.run(r2, 'B2', 'Maintenance');
  insertBed.run(r3, 'B1', 'Available');
  insertBed.run(r3, 'B2', 'Available');
  insertBed.run(r3, 'B3', 'Available');
  insertBed.run(r4, 'B1', 'Available');
  insertBed.run(r4, 'B2', 'Maintenance');
  const b10 = Number(insertBed.run(r5, 'B1', 'Occupied').lastInsertRowid);
  insertBed.run(r6, 'B1', 'Available');

  // 5. Admissions
  const insertAdmission = db.prepare(
    'INSERT INTO admissions (patient_id, bed_id, doctor_id, admission_date, discharge_date, status, reason, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertAdmission.run(
    pat1Id,
    b1,
    doc1Id,
    '2026-12-12 10:30:00',
    null,
    'Admitted',
    'Hypertensive urgency & cardiac telemetry monitoring',
    'BP stabilized at 128/82 mmHg. Continue monitoring and oral antihypertensives.'
  );
  insertAdmission.run(
    pat3Id,
    b10,
    doc3Id,
    '2026-12-13 15:15:00',
    null,
    'Admitted',
    'Acute COPD exacerbation & nebulization support',
    'SpO2 maintaining 96% on room air. Ready for step-down review.'
  );

  // 6. Medicines (Pharmacy Catalog)
  const insertMedicine = db.prepare(
    'INSERT INTO medicines (sku, name, generic_name, category, form, strength, unit_price, stock_qty, manufacturer) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const m1 = Number(insertMedicine.run('MED-101', 'Telma 40 Tablet', 'Telmisartan', 'Cardiology', 'Tablet', '40 mg', 145.0, 180, 'Glenmark').lastInsertRowid);
  const m2 = Number(insertMedicine.run('MED-102', 'Amlopres 5 Tablet', 'Amlodipine', 'Cardiology', 'Tablet', '5 mg', 68.0, 220, 'Cipla').lastInsertRowid);
  const m3 = Number(insertMedicine.run('MED-103', 'Atorva 10 Tablet', 'Atorvastatin', 'Cardiology', 'Tablet', '10 mg', 112.0, 150, 'Zydus').lastInsertRowid);
  const m4 = Number(insertMedicine.run('MED-104', 'Dolo 650 Tablet', 'Paracetamol', 'Analgesic', 'Tablet', '650 mg', 34.0, 400, 'Micro Labs').lastInsertRowid);
  const m5 = Number(insertMedicine.run('MED-105', 'Azithral 500 Tablet', 'Azithromycin', 'Antibiotic', 'Tablet', '500 mg', 132.0, 110, 'Alembic').lastInsertRowid);
  const m6 = Number(insertMedicine.run('MED-106', 'Pan-D Capsule', 'Pantoprazole + Domperidone', 'Gastroenterology', 'Capsule', '40 mg / 30 mg', 198.0, 160, 'Alkem').lastInsertRowid);
  const m7 = Number(insertMedicine.run('MED-107', 'Budecort 200 Inhaler', 'Budesonide', 'Pulmonology', 'Inhaler', '200 mcg', 385.0, 65, 'Cipla').lastInsertRowid);
  const m8 = Number(insertMedicine.run('MED-108', 'Montair LC Tablet', 'Montelukast + Levocetirizine', 'Pulmonology', 'Tablet', '10 mg / 5 mg', 210.0, 140, 'Cipla').lastInsertRowid);
  const m9 = Number(insertMedicine.run('MED-109', 'Thyronorm 50 Tablet', 'Levothyroxine Sodium', 'Endocrinology', 'Tablet', '50 mcg', 124.0, 190, 'Abbott').lastInsertRowid);
  const m10 = Number(insertMedicine.run('MED-110', 'Glycomet-GP 1 Tablet', 'Glimepiride + Metformin', 'Endocrinology', 'Tablet', '1 mg / 500 mg', 158.0, 175, 'USV').lastInsertRowid);
  const m11 = Number(insertMedicine.run('MED-111', 'Sumatriptan 50 Tablet', 'Sumatriptan', 'Neurology', 'Tablet', '50 mg', 240.0, 90, 'Sun Pharma').lastInsertRowid);
  const m12 = Number(insertMedicine.run('MED-112', 'Ascoril LS Syrup', 'Levosalbutamol + Ambroxol', 'Pulmonology', 'Syrup', '100 ml', 128.0, 130, 'Glenmark').lastInsertRowid);

  // 7. Consultations
  const insertConsultation = db.prepare(
    'INSERT INTO consultations (consultation_code, patient_id, doctor_id, scheduled_at, consultation_type, status, chief_complaint, diagnosis, doctor_notes, advice, follow_up_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const c1 = Number(
    insertConsultation.run(
      'CONS-2026-101',
      pat1Id,
      doc1Id,
      '2026-12-01 11:00:00',
      'Online Video',
      'Completed',
      'Morning headaches and elevated home BP reading (152/94 mmHg)',
      'Stage 1 Essential Hypertension with Dyslipidemia',
      'Patient reports work-related stress and high sodium intake. ECG normal sinus rhythm. Lipid panel shows borderline LDL (148 mg/dL). Initiated Telmisartan + low-dose statin.',
      'Restrict dietary sodium to < 2g/day, brisk walking 30 mins daily, maintain home BP log twice daily.',
      '2026-12-18'
    ).lastInsertRowid
  );

  const c2 = Number(
    insertConsultation.run(
      'CONS-2026-102',
      pat1Id,
      doc1Id,
      '2026-12-14 09:30:00',
      'In-Person',
      'Completed',
      'In-patient cardiology ward round review & medication reconciliation',
      'Controlled Essential Hypertension (In-patient Telemetry)',
      '24-hour telemetry unremarkable. BP well controlled at 124/78 mmHg. Adding low-dose Amlodipine and gastric protection during stress recovery.',
      'Continue antihypertensives without skipping doses. Avoid NSAIDs. Report any dizziness or pedal edema immediately.',
      '2026-12-22'
    ).lastInsertRowid
  );

  // Upcoming consultation for Aarav Sharma
  insertConsultation.run(
    'CONS-2026-103',
    pat1Id,
    doc1Id,
    '2026-12-18 16:00:00',
    'Online Video',
    'Scheduled',
    'Post-discharge blood pressure & lipid follow-up review',
    '',
    '',
    '',
    ''
  );

  // Consultations for other patients
  const c4 = Number(
    insertConsultation.run(
      'CONS-2026-104',
      pat2Id,
      doc2Id,
      '2026-12-10 14:30:00',
      'Online Video',
      'Completed',
      'Fatigue and TSH follow-up (TSH 5.8 mIU/L)',
      'Subclinical Hypothyroidism - Dose Titration',
      'Reviewed morning thyroid profile. Increased Levothyroxine maintenance check and advised vitamin D supplementation.',
      'Take Thyronorm on an empty stomach 45 minutes before breakfast. Repeat TSH after 6 weeks.',
      '2027-01-25'
    ).lastInsertRowid
  );

  insertConsultation.run(
    'CONS-2026-105',
    pat2Id,
    doc2Id,
    '2026-12-16 10:30:00',
    'Online Video',
    'Scheduled',
    'Seasonal viral fever and mild sore throat check-in',
    '',
    '',
    '',
    ''
  );

  const c6 = Number(
    insertConsultation.run(
      'CONS-2026-106',
      pat3Id,
      doc3Id,
      '2026-12-14 11:15:00',
      'In-Person',
      'Completed',
      'Productive cough and mild exertional wheezing',
      'COPD Exacerbation (Recovering) + Type 2 Diabetes',
      'Bilateral air entry improved, scattered rhonchi resolving. Continue metered-dose inhaler and mucolytic syrup.',
      'Use spacer with Budecort inhaler and rinse mouth after every puff. Keep blood sugars monitored closely.',
      '2026-12-21'
    ).lastInsertRowid
  );

  insertConsultation.run(
    'CONS-2026-107',
    pat4Id,
    doc1Id,
    '2026-12-16 17:00:00',
    'Online Video',
    'Scheduled',
    'Occasional palpitations associated with migraine episodes',
    '',
    '',
    '',
    ''
  );

  // 8. Prescriptions
  const insertRx = db.prepare(
    'INSERT INTO prescriptions (consultation_id, medicine_id, medicine_name, dosage, frequency, duration, instructions, pharmacy_available, unit_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  // For CONS-2026-101 (Aarav - already ordered & paid)
  const rx1 = Number(insertRx.run(c1, m1, 'Telma 40 Tablet', '1 Tablet (40 mg)', 'Once daily (Morning)', '30 Days', 'Take after breakfast with water', 1, 145.0).lastInsertRowid);
  const rx2 = Number(insertRx.run(c1, m3, 'Atorva 10 Tablet', '1 Tablet (10 mg)', 'Once daily (Bedtime)', '30 Days', 'Take at night after dinner', 1, 112.0).lastInsertRowid);

  // For CONS-2026-102 (Aarav - ready to purchase in pharmacy!)
  insertRx.run(c2, m1, 'Telma 40 Tablet', '1 Tablet (40 mg)', 'Once daily (Morning)', '30 Days', 'Continue morning dose regularly', 1, 145.0);
  insertRx.run(c2, m2, 'Amlopres 5 Tablet', '1 Tablet (5 mg)', 'Once daily (Evening)', '15 Days', 'Monitor BP before evening dose', 1, 68.0);
  insertRx.run(c2, m6, 'Pan-D Capsule', '1 Capsule', 'Once daily (Before breakfast)', '15 Days', 'Take 30 mins prior to first meal', 1, 198.0);

  // For Ananya (CONS-2026-104)
  insertRx.run(c4, m9, 'Thyronorm 50 Tablet', '1 Tablet (50 mcg)', 'Once daily (Empty stomach)', '60 Days', 'Wait 45 mins before tea/coffee', 1, 124.0);
  insertRx.run(c4, m4, 'Dolo 650 Tablet', '1 Tablet (650 mg)', 'SOS (Max 3/day)', '5 Days', 'Take only if fever or body ache > 100°F', 1, 34.0);

  // For Rohan (CONS-2026-106)
  insertRx.run(c6, m7, 'Budecort 200 Inhaler', '2 Puffs', 'Twice daily', '30 Days', 'Rinse mouth with water after inhalation', 1, 385.0);
  insertRx.run(c6, m12, 'Ascoril LS Syrup', '10 ml', 'Three times daily', '7 Days', 'Shake well before use', 1, 128.0);
  insertRx.run(c6, m10, 'Glycomet-GP 1 Tablet', '1 Tablet', 'Once daily (Before breakfast)', '30 Days', 'Do not skip breakfast after dose', 1, 158.0);

  // 9. Sample Pharmacy Order & Receipt for Aarav's earlier consultation (CONS-2026-101)
  const insertOrder = db.prepare(
    'INSERT INTO pharmacy_orders (order_code, patient_id, consultation_id, status, total_amount, delivery_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertOrderItem = db.prepare(
    'INSERT INTO pharmacy_order_items (order_id, prescription_id, medicine_id, medicine_name, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertReceipt = db.prepare(
    'INSERT INTO payment_receipts (receipt_number, order_id, patient_id, transaction_id, payment_mode, payment_details, amount_paid, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const ord1 = Number(
    insertOrder.run(
      'PHM-2026-1001',
      pat1Id,
      c1,
      'Delivered',
      369.0,
      '42 Residency Road, Indiranagar, Bengaluru 560038',
      '2026-12-01 12:15:00'
    ).lastInsertRowid
  );
  insertOrderItem.run(ord1, rx1, m1, 'Telma 40 Tablet', 1, 145.0, 145.0);
  insertOrderItem.run(ord1, rx2, m3, 'Atorva 10 Tablet', 2, 112.0, 224.0);

  insertReceipt.run(
    'RCPT-2026-9001',
    ord1,
    pat1Id,
    'TXN-UPI-77492018',
    'UPI',
    'aarav.sharma@okhdfcbank',
    369.0,
    '2026-12-01 12:15:12'
  );
}

// Allow running directly via `npm run seed`
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  initSchema();
  resetAndSeed();
  console.log('CarePulse database initialized and seeded successfully.');
  closeDb();
}
