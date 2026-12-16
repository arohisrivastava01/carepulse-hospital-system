import { getDb } from './connection.js';

export interface PatientFullRow {
  id: number;
  user_id: number;
  mrn: string;
  full_name: string;
  email: string;
  phone: string;
  age: number;
  gender: string;
  blood_group: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  allergies: string;
  medical_history: string;
  assigned_doctor_id: number | null;
  assigned_doctor_name: string | null;
  assigned_doctor_specialty: string | null;
}

export function getPatientProfileById(patientId: number) {
  const db = getDb();
  const patient = db
    .prepare(
      `SELECT p.*, u.full_name, u.email, u.phone,
              du.full_name AS assigned_doctor_name,
              d.specialty AS assigned_doctor_specialty,
              d.department AS assigned_doctor_department
       FROM patients p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN doctors d ON d.id = p.assigned_doctor_id
       LEFT JOIN users du ON du.id = d.user_id
       WHERE p.id = ?`
    )
    .get(patientId) as PatientFullRow | undefined;

  if (!patient) return null;

  const activeAdmission = db
    .prepare(
      `SELECT a.id, a.admission_date, a.discharge_date, a.status, a.reason, a.notes,
              b.id AS bed_id, b.bed_number, b.status AS bed_status,
              r.ward_name, r.room_number, r.room_type, r.floor, r.daily_rate,
              du.full_name AS doctor_name, d.specialty AS doctor_specialty
       FROM admissions a
       JOIN beds b ON b.id = a.bed_id
       JOIN rooms r ON r.id = b.room_id
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       WHERE a.patient_id = ? AND a.status = 'Admitted'
       ORDER BY a.admission_date DESC
       LIMIT 1`
    )
    .get(patientId);

  const admissionHistory = db
    .prepare(
      `SELECT a.id, a.admission_date, a.discharge_date, a.status, a.reason, a.notes,
              b.bed_number, r.ward_name, r.room_number, r.room_type,
              du.full_name AS doctor_name
       FROM admissions a
       JOIN beds b ON b.id = a.bed_id
       JOIN rooms r ON r.id = b.room_id
       JOIN doctors d ON d.id = a.doctor_id
       JOIN users du ON du.id = d.user_id
       WHERE a.patient_id = ?
       ORDER BY a.admission_date DESC`
    )
    .all(patientId);

  return {
    ...patient,
    active_admission: activeAdmission ?? null,
    admission_history: admissionHistory,
  };
}

export function attachPrescriptionsToConsultations(consultations: Record<string, unknown>[]) {
  const db = getDb();
  const rxStmt = db.prepare(
    `SELECT pr.*, m.sku, m.generic_name, m.form, m.strength, m.stock_qty,
            COALESCE(m.unit_price, pr.unit_price) AS catalog_unit_price
     FROM prescriptions pr
     LEFT JOIN medicines m ON m.id = pr.medicine_id
     WHERE pr.consultation_id = ?
     ORDER BY pr.id ASC`
  );

  return consultations.map((c) => ({
    ...c,
    prescriptions: rxStmt.all(c.id as number),
  }));
}

export function getOrdersWithItemsAndReceipts(whereSql = '', params: (string | number)[] = []) {
  const db = getDb();
  const orders = db
    .prepare(
      `SELECT o.*,
              pu.full_name AS patient_name, p.mrn AS patient_mrn, pu.phone AS patient_phone,
              c.consultation_code,
              r.id AS receipt_id, r.receipt_number, r.transaction_id, r.payment_mode,
              r.payment_details, r.amount_paid, r.paid_at
       FROM pharmacy_orders o
       JOIN patients p ON p.id = o.patient_id
       JOIN users pu ON pu.id = p.user_id
       LEFT JOIN consultations c ON c.id = o.consultation_id
       LEFT JOIN payment_receipts r ON r.order_id = o.id
       ${whereSql}
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(...params) as Record<string, unknown>[];

  const itemsStmt = db.prepare(
    `SELECT oi.*, m.sku, m.form, m.strength
     FROM pharmacy_order_items oi
     LEFT JOIN medicines m ON m.id = oi.medicine_id
     WHERE oi.order_id = ?
     ORDER BY oi.id ASC`
  );

  return orders.map((order) => ({
    ...order,
    items: itemsStmt.all(order.id as number),
  }));
}
