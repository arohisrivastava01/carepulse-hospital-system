export type UserRole = 'patient' | 'doctor' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  fullName: string;
  phone: string;
  patientId?: number;
  doctorId?: number;
}

export interface PublicDoctor {
  id: number;
  employee_code: string;
  full_name: string;
  specialty: string;
  department: string;
  qualification: string;
  consultation_fee: number;
  available: number;
}

export interface AdmissionInfo {
  id: number;
  admission_date: string;
  discharge_date: string | null;
  status: 'Admitted' | 'Discharged';
  reason: string;
  notes: string;
  bed_id?: number;
  bed_number: string;
  bed_status?: string;
  ward_name: string;
  room_number: string;
  room_type: string;
  floor?: number;
  daily_rate?: number;
  doctor_name: string;
  doctor_specialty?: string;
}

export interface PatientProfile {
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
  assigned_doctor_department?: string | null;
  active_admission: AdmissionInfo | null;
  admission_history: AdmissionInfo[];
}

export interface PrescriptionItem {
  id: number;
  consultation_id: number;
  medicine_id: number | null;
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  pharmacy_available: number;
  unit_price: number;
  catalog_unit_price?: number;
  sku?: string;
  generic_name?: string;
  form?: string;
  strength?: string;
  stock_qty?: number;
}

export interface Consultation {
  id: number;
  consultation_code: string;
  patient_id: number;
  doctor_id: number;
  scheduled_at: string;
  consultation_type: 'Online Video' | 'In-Person';
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  chief_complaint: string;
  diagnosis: string;
  doctor_notes: string;
  advice: string;
  follow_up_date: string;
  updated_at: string;
  doctor_name: string;
  doctor_code?: string;
  doctor_specialty: string;
  doctor_department?: string;
  doctor_qualification?: string;
  doctor_license?: string;
  patient_name: string;
  patient_mrn: string;
  patient_age: number;
  patient_gender: string;
  patient_blood_group: string;
  patient_phone: string;
  patient_allergies: string;
  patient_medical_history?: string;
  active_admission_id?: number | null;
  bed_number?: string | null;
  ward_name?: string | null;
  room_number?: string | null;
  prescriptions: PrescriptionItem[];
}

export interface Medicine {
  id: number;
  sku: string;
  name: string;
  generic_name: string;
  category: string;
  form: string;
  strength: string;
  unit_price: number;
  stock_qty: number;
  manufacturer: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  prescription_id: number | null;
  medicine_id: number | null;
  medicine_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  sku?: string;
  form?: string;
  strength?: string;
}

export interface PharmacyOrder {
  id: number;
  order_code: string;
  patient_id: number;
  consultation_id: number | null;
  consultation_code?: string | null;
  status: string;
  total_amount: number;
  delivery_address: string;
  created_at: string;
  patient_name: string;
  patient_mrn: string;
  patient_phone: string;
  receipt_id: number;
  receipt_number: string;
  transaction_id: string;
  payment_mode: 'UPI' | 'Card' | 'Net Banking';
  payment_details: string;
  amount_paid: number;
  paid_at: string;
  items: OrderItem[];
}

export interface Bed {
  id: number;
  room_id: number;
  bed_number: string;
  status: 'Available' | 'Occupied' | 'Maintenance';
  admission_id: number | null;
  admission_date: string | null;
  admission_reason: string | null;
  admission_notes: string | null;
  patient_id: number | null;
  patient_mrn: string | null;
  patient_name: string | null;
  patient_phone: string | null;
  doctor_id: number | null;
  doctor_name: string | null;
  doctor_specialty: string | null;
}

export interface Room {
  id: number;
  ward_name: string;
  room_number: string;
  room_type: 'General' | 'Semi-Private' | 'Private' | 'ICU';
  floor: number;
  daily_rate: number;
  beds: Bed[];
}
