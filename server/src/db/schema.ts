import { getDb } from './connection.js';

export function initSchema(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('patient', 'doctor', 'admin')),
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_code TEXT UNIQUE NOT NULL,
      specialty TEXT NOT NULL,
      department TEXT NOT NULL,
      qualification TEXT NOT NULL,
      license_number TEXT NOT NULL,
      consultation_fee REAL NOT NULL DEFAULT 500,
      available INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mrn TEXT UNIQUE NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      blood_group TEXT NOT NULL,
      address TEXT NOT NULL,
      emergency_contact_name TEXT NOT NULL,
      emergency_contact_phone TEXT NOT NULL,
      allergies TEXT NOT NULL DEFAULT 'None reported',
      medical_history TEXT NOT NULL DEFAULT 'No significant prior history',
      assigned_doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ward_name TEXT NOT NULL,
      room_number TEXT UNIQUE NOT NULL,
      room_type TEXT NOT NULL CHECK(room_type IN ('General', 'Semi-Private', 'Private', 'ICU')),
      floor INTEGER NOT NULL,
      daily_rate REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS beds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      bed_number TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Available', 'Occupied', 'Maintenance')) DEFAULT 'Available',
      UNIQUE(room_id, bed_number)
    );

    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      bed_id INTEGER NOT NULL REFERENCES beds(id) ON DELETE RESTRICT,
      doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
      admission_date TEXT NOT NULL,
      discharge_date TEXT,
      status TEXT NOT NULL CHECK(status IN ('Admitted', 'Discharged')) DEFAULT 'Admitted',
      reason TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consultation_code TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      scheduled_at TEXT NOT NULL,
      consultation_type TEXT NOT NULL CHECK(consultation_type IN ('Online Video', 'In-Person')) DEFAULT 'Online Video',
      status TEXT NOT NULL CHECK(status IN ('Scheduled', 'Completed', 'Cancelled')) DEFAULT 'Scheduled',
      chief_complaint TEXT NOT NULL,
      diagnosis TEXT NOT NULL DEFAULT '',
      doctor_notes TEXT NOT NULL DEFAULT '',
      advice TEXT NOT NULL DEFAULT '',
      follow_up_date TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      generic_name TEXT NOT NULL,
      category TEXT NOT NULL,
      form TEXT NOT NULL,
      strength TEXT NOT NULL,
      unit_price REAL NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 100,
      manufacturer TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consultation_id INTEGER NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
      medicine_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
      medicine_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      frequency TEXT NOT NULL,
      duration TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      pharmacy_available INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pharmacy_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      consultation_id INTEGER REFERENCES consultations(id) ON DELETE SET NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending Payment', 'Paid', 'Dispensed', 'Delivered')) DEFAULT 'Paid',
      total_amount REAL NOT NULL,
      delivery_address TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pharmacy_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
      prescription_id INTEGER REFERENCES prescriptions(id) ON DELETE SET NULL,
      medicine_id INTEGER REFERENCES medicines(id) ON DELETE SET NULL,
      medicine_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT UNIQUE NOT NULL,
      order_id INTEGER UNIQUE NOT NULL REFERENCES pharmacy_orders(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      transaction_id TEXT UNIQUE NOT NULL,
      payment_mode TEXT NOT NULL CHECK(payment_mode IN ('UPI', 'Card', 'Net Banking')),
      payment_details TEXT NOT NULL,
      amount_paid REAL NOT NULL,
      paid_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}
