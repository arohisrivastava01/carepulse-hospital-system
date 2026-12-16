export type UserRole = 'patient' | 'doctor' | 'admin';

export interface AuthPayload {
  userId: number;
  email: string;
  role: UserRole;
  fullName: string;
  patientId?: number;
  doctorId?: number;
}

export interface PrescriptionInput {
  medicineId?: number | null;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}
