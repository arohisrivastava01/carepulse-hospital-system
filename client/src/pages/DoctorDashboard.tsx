import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  ClipboardCheck,
  Download,
  FilePlus2,
  Pill,
  Printer,
  Stethoscope,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Navbar, type NavTab } from '../components/Navbar';
import { PrescriptionDocModal } from '../components/PrescriptionDoc';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Consultation, Medicine, PatientProfile } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadPrescriptionPdf } from '../utils/pdf';

interface DoctorOverview {
  doctor: {
    id: number;
    full_name: string;
    employee_code: string;
    specialty: string;
    department: string;
    qualification: string;
    license_number: string;
  };
  stats: {
    totalPatients: number;
    scheduledConsultations: number;
    completedConsultations: number;
    admittedPatients: number;
  };
}

interface DoctorPatientSummary {
  id: number;
  mrn: string;
  full_name: string;
  email: string;
  phone: string;
  age: number;
  gender: string;
  blood_group: string;
  allergies: string;
  medical_history: string;
  active_admission_id: number | null;
  admission_date: string | null;
  admission_reason: string | null;
  bed_number: string | null;
  ward_name: string | null;
  room_number: string | null;
  room_type: string | null;
}

const TABS: NavTab[] = [
  { id: 'queue', label: 'Consultation Queue' },
  { id: 'patients', label: 'My Patients & Admissions' },
  { id: 'pharmacy', label: 'Pharmacy Catalog' },
];

export function DoctorDashboard() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('queue');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<DoctorOverview | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);

  const [statusFilter, setStatusFilter] = useState<'All' | 'Scheduled' | 'Completed'>('All');
  const [selectedConsultationId, setSelectedConsultationId] = useState<number | null>(null);
  const [previewConsultation, setPreviewConsultation] = useState<Consultation | null>(null);

  // Clinical Editor state
  const [clinicalForm, setClinicalForm] = useState({
    diagnosis: '',
    doctorNotes: '',
    advice: '',
    followUpDate: '',
    status: 'Completed' as 'Scheduled' | 'Completed' | 'Cancelled',
  });
  const [savingNotes, setSavingNotes] = useState(false);

  // Prescription upload form
  const [rxForm, setRxForm] = useState({
    medicineId: '',
    medicineName: '',
    dosage: '1 Tablet',
    frequency: 'Twice daily',
    duration: '7 Days',
    instructions: 'After meals',
  });
  const [addingRx, setAddingRx] = useState(false);
  const [rxToDelete, setRxToDelete] = useState<{ consultationId: number; rxId: number; name: string } | null>(null);
  const [deletingRx, setDeletingRx] = useState(false);

  // Full Patient Record Modal
  const [patientModalData, setPatientModalData] = useState<{
    patient: PatientProfile;
    consultations: Consultation[];
  } | null>(null);
  const patientDialogRef = useRef<HTMLDialogElement>(null);
  const patientDialogTitleId = useId();

  // Pharmacy search
  const [medSearch, setMedSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, consRes, patRes, medRes] = await Promise.all([
        apiRequest<DoctorOverview>('/api/doctor/overview'),
        apiRequest<{ consultations: Consultation[] }>('/api/doctor/consultations'),
        apiRequest<{ patients: DoctorPatientSummary[] }>('/api/doctor/patients'),
        apiRequest<{ medicines: Medicine[] }>('/api/pharmacy/medicines'),
      ]);
      setOverview(ovRes);
      setConsultations(consRes.consultations);
      setPatients(patRes.patients);
      setMedicines(medRes.medicines);

      if (medRes.medicines.length > 0) {
        setRxForm((prev) =>
          prev.medicineId ? prev : { ...prev, medicineId: String(medRes.medicines[0].id), medicineName: '' }
        );
      }

      if (consRes.consultations.length > 0) {
        setSelectedConsultationId((prev) => prev ?? consRes.consultations[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load doctor dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedConsultation = useMemo(
    () => consultations.find((c) => c.id === selectedConsultationId) ?? null,
    [consultations, selectedConsultationId]
  );

  useEffect(() => {
    if (!selectedConsultation) return;
    setClinicalForm({
      diagnosis: selectedConsultation.diagnosis || '',
      doctorNotes: selectedConsultation.doctor_notes || '',
      advice: selectedConsultation.advice || '',
      followUpDate: selectedConsultation.follow_up_date || '',
      status: selectedConsultation.status === 'Scheduled' ? 'Completed' : selectedConsultation.status,
    });
  }, [selectedConsultation]);

  useEffect(() => {
    const dialog = patientDialogRef.current;
    if (!dialog) return;
    if (patientModalData && !dialog.open) dialog.showModal();
    else if (!patientModalData && dialog.open) dialog.close();
  }, [patientModalData]);

  const filteredConsultations = useMemo(() => {
    if (statusFilter === 'All') return consultations;
    return consultations.filter((c) => c.status === statusFilter);
  }, [consultations, statusFilter]);

  const filteredMedicines = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.generic_name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [medicines, medSearch]);

  const openPatientRecord = async (patientId: number) => {
    try {
      const res = await apiRequest<{ patient: PatientProfile; consultations: Consultation[] }>(
        `/api/doctor/patients/${patientId}`
      );
      setPatientModalData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open patient record.', 'error');
    }
  };

  const handleSaveClinicalNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConsultation) return;
    setSavingNotes(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/doctor/consultations/${selectedConsultation.id}`, {
        method: 'PUT',
        body: JSON.stringify(clinicalForm),
      });
      showToast(res.message, 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save clinical notes.', 'error');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleAddPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConsultation) return;
    setAddingRx(true);
    try {
      const useCatalog = rxForm.medicineId !== 'custom';
      const res = await apiRequest<{ message: string }>(
        `/api/doctor/consultations/${selectedConsultation.id}/prescriptions`,
        {
          method: 'POST',
          body: JSON.stringify({
            medicineId: useCatalog ? Number(rxForm.medicineId) : null,
            medicineName: useCatalog ? undefined : rxForm.medicineName,
            dosage: rxForm.dosage,
            frequency: rxForm.frequency,
            duration: rxForm.duration,
            instructions: rxForm.instructions,
          }),
        }
      );
      showToast(res.message, 'success');
      if (!useCatalog) setRxForm((prev) => ({ ...prev, medicineName: '' }));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to prescribe medicine.', 'error');
    } finally {
      setAddingRx(false);
    }
  };

  const confirmDeletePrescription = async () => {
    if (!rxToDelete) return;
    setDeletingRx(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/doctor/consultations/${rxToDelete.consultationId}/prescriptions/${rxToDelete.rxId}`,
        { method: 'DELETE' }
      );
      showToast(res.message, 'info');
      setRxToDelete(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove prescription item.', 'error');
    } finally {
      setDeletingRx(false);
    }
  };

  if (!user) return null;

  return (
    <div className="app-shell">
      <Navbar user={user} tabs={TABS} activeTab={activeTab} onTabChange={setActiveTab} onLogout={logout} />

      <main className="app-main" id="main-content" tabIndex={-1}>
        <div className="page-header">
          <div>
            <h1>Doctor Clinical Workbench</h1>
            <p className="page-subtitle">
              {overview ? (
                <>
                  {overview.doctor.specialty} ({overview.doctor.department}) •{' '}
                  <span className="mono">{overview.doctor.employee_code}</span> • Reg.{' '}
                  <span className="mono">{overview.doctor.license_number}</span>
                </>
              ) : (
                'Loading clinical profile...'
              )}
            </p>
          </div>
        </div>

        {overview ? (
          <div className="stats-grid">
            <div className="stat-card">
              <div>
                <div className="stat-label">Assigned / Visiting Patients</div>
                <div className="stat-value">{overview.stats.totalPatients}</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <Users size={20} />
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Upcoming Queue</div>
                <div className="stat-value">{overview.stats.scheduledConsultations}</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <Stethoscope size={20} />
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Completed Consultations</div>
                <div className="stat-value">{overview.stats.completedConsultations}</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <ClipboardCheck size={20} />
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Admitted In-Patients</div>
                <div className="stat-value">{overview.stats.admittedPatients}</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <BedDouble size={20} />
              </div>
            </div>
          </div>
        ) : null}

        {loading && !overview ? <div className="card">Loading queue and patient records...</div> : null}

        {/* TAB 1: CONSULTATION QUEUE & CLINICAL PRESCRIPTION WORKSPACE */}
        {activeTab === 'queue' ? (
          <div className="grid-2" style={{ gridTemplateColumns: 'minmax(300px, 0.95fr) minmax(360px, 1.35fr)', alignItems: 'start' }}>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Patient Queue</h2>
                <div className="row-wrap" style={{ gap: '0.35rem' }}>
                  {(['All', 'Scheduled', 'Completed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredConsultations.length === 0 ? (
                <div className="empty-state">No consultations match the selected filter.</div>
              ) : (
                <div className="stack">
                  {filteredConsultations.map((c) => {
                    const selected = c.id === selectedConsultationId;
                    return (
                      <div
                        key={c.id}
                        style={{
                          border: selected ? '2px solid var(--brand-primary)' : '1px solid var(--border-subtle)',
                          background: selected ? 'var(--bg-teal-soft)' : 'var(--bg-muted)',
                          borderRadius: 'var(--radius-sm)',
                          padding: '0.85rem',
                        }}
                      >
                        <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                            {c.consultation_code}
                          </span>
                          <div className="row-wrap" style={{ gap: '0.35rem' }}>
                            {c.active_admission_id ? (
                              <span className="badge badge-danger">
                                Bed {c.room_number}/{c.bed_number}
                              </span>
                            ) : null}
                            <StatusBadge status={c.status} />
                          </div>
                        </div>

                        <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                          {c.patient_name}{' '}
                          <span className="mono" style={{ fontWeight: 500, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            ({c.patient_mrn})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0.5rem' }}>
                          {formatDateTime(c.scheduled_at)} • {c.consultation_type}
                          <br />
                          Complaint: {c.chief_complaint}
                        </div>

                        <div className="row-wrap">
                          <button
                            type="button"
                            className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setSelectedConsultationId(c.id)}
                          >
                            {selected ? 'Active Workspace' : 'Open Consultation'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => openPatientRecord(c.patient_id)}
                          >
                            Full Profile
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card">
              {!selectedConsultation ? (
                <div className="empty-state">Select a consultation from the queue to log notes and prescribe medicines.</div>
              ) : (
                <div className="stack">
                  <div className="card-header" style={{ marginBottom: 0 }}>
                    <div>
                      <div className="row-wrap">
                        <h2 className="card-title">{selectedConsultation.patient_name}</h2>
                        <span className="mono badge badge-neutral">{selectedConsultation.patient_mrn}</span>
                        <StatusBadge status={selectedConsultation.status} />
                      </div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        {selectedConsultation.patient_age} yrs • {selectedConsultation.patient_gender} • Blood{' '}
                        <strong>{selectedConsultation.patient_blood_group}</strong> •{' '}
                        {selectedConsultation.consultation_code}
                      </div>
                    </div>

                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewConsultation(selectedConsultation)}
                      >
                        <Printer size={15} aria-hidden="true" />
                        Print Rx
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => downloadPrescriptionPdf(selectedConsultation)}
                      >
                        <Download size={15} aria-hidden="true" />
                        PDF
                      </button>
                    </div>
                  </div>

                  {selectedConsultation.active_admission_id ? (
                    <div className="alert alert-info">
                      <BedDouble size={18} aria-hidden="true" />
                      <span>
                        <strong>In-Patient Admission:</strong> {selectedConsultation.ward_name} — Room{' '}
                        <strong>{selectedConsultation.room_number}</strong>, Bed{' '}
                        <strong>{selectedConsultation.bed_number}</strong>
                      </span>
                    </div>
                  ) : null}

                  <div className="alert alert-warning">
                    <div>
                      <strong>Allergies:</strong> {selectedConsultation.patient_allergies || 'None reported'}
                      {selectedConsultation.patient_medical_history ? (
                        <div style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                          <strong>Medical History:</strong> {selectedConsultation.patient_medical_history}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <form onSubmit={handleSaveClinicalNotes}>
                    <h3 style={{ fontSize: '0.98rem', marginBottom: '0.6rem' }}>1. Clinical Diagnosis &amp; Notes</h3>
                    <div className="field">
                      <label htmlFor="doc-diag">Diagnosis</label>
                      <input
                        id="doc-diag"
                        type="text"
                        required
                        placeholder="Primary clinical diagnosis..."
                        value={clinicalForm.diagnosis}
                        onChange={(e) => setClinicalForm({ ...clinicalForm, diagnosis: e.target.value })}
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="doc-notes">Clinical Notes &amp; Findings</label>
                      <textarea
                        id="doc-notes"
                        placeholder="Examination findings, vitals, assessment..."
                        value={clinicalForm.doctorNotes}
                        onChange={(e) => setClinicalForm({ ...clinicalForm, doctorNotes: e.target.value })}
                      />
                    </div>

                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="doc-advice">Patient Advice / Precautions</label>
                        <input
                          id="doc-advice"
                          type="text"
                          placeholder="Diet, rest, warning signs..."
                          value={clinicalForm.advice}
                          onChange={(e) => setClinicalForm({ ...clinicalForm, advice: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="doc-followup">Follow-up Date</label>
                        <input
                          id="doc-followup"
                          type="date"
                          value={clinicalForm.followUpDate}
                          onChange={(e) => setClinicalForm({ ...clinicalForm, followUpDate: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="doc-status">Consultation Status</label>
                        <select
                          id="doc-status"
                          value={clinicalForm.status}
                          onChange={(e) =>
                            setClinicalForm({
                              ...clinicalForm,
                              status: e.target.value as 'Scheduled' | 'Completed' | 'Cancelled',
                            })
                          }
                        >
                          <option value="Completed">Completed</option>
                          <option value="Scheduled">Scheduled</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={savingNotes}>
                      {savingNotes ? 'Saving Clinical Notes...' : 'Save Diagnosis & Notes'}
                    </button>
                  </form>

                  <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

                  <div>
                    <h3 style={{ fontSize: '0.98rem', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <FilePlus2 size={17} aria-hidden="true" />
                      2. Prescribe / Upload Online Medicines
                    </h3>

                    <form onSubmit={handleAddPrescription} style={{ marginBottom: '1rem' }}>
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="rx-med">Pharmacy Medicine</label>
                          <select
                            id="rx-med"
                            value={rxForm.medicineId}
                            onChange={(e) => setRxForm({ ...rxForm, medicineId: e.target.value })}
                          >
                            {medicines.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.strength}) — {formatCurrency(m.unit_price)} [{m.stock_qty} in stock]
                              </option>
                            ))}
                            <option value="custom">Custom / External Medicine</option>
                          </select>
                        </div>

                        {rxForm.medicineId === 'custom' ? (
                          <div className="field">
                            <label htmlFor="rx-custom-name">Custom Medicine Name</label>
                            <input
                              id="rx-custom-name"
                              type="text"
                              required
                              value={rxForm.medicineName}
                              onChange={(e) => setRxForm({ ...rxForm, medicineName: e.target.value })}
                              placeholder="Medicine name & strength"
                            />
                          </div>
                        ) : null}

                        <div className="field">
                          <label htmlFor="rx-dosage">Dosage</label>
                          <input
                            id="rx-dosage"
                            type="text"
                            required
                            value={rxForm.dosage}
                            onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })}
                            placeholder="e.g., 1 Tablet (500 mg)"
                          />
                        </div>

                        <div className="field">
                          <label htmlFor="rx-freq">Frequency</label>
                          <input
                            id="rx-freq"
                            type="text"
                            required
                            value={rxForm.frequency}
                            onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })}
                            placeholder="e.g., Twice daily"
                          />
                        </div>

                        <div className="field">
                          <label htmlFor="rx-dur">Duration</label>
                          <input
                            id="rx-dur"
                            type="text"
                            required
                            value={rxForm.duration}
                            onChange={(e) => setRxForm({ ...rxForm, duration: e.target.value })}
                            placeholder="e.g., 14 Days"
                          />
                        </div>

                        <div className="field">
                          <label htmlFor="rx-inst">Instructions</label>
                          <input
                            id="rx-inst"
                            type="text"
                            value={rxForm.instructions}
                            onChange={(e) => setRxForm({ ...rxForm, instructions: e.target.value })}
                            placeholder="e.g., After breakfast"
                          />
                        </div>
                      </div>

                      <button type="submit" className="btn btn-secondary" disabled={addingRx}>
                        <Pill size={15} aria-hidden="true" />
                        {addingRx ? 'Uploading to Prescription...' : 'Add Medicine to Prescription'}
                      </button>
                    </form>

                    <div className="table-wrapper" tabIndex={0} role="region" aria-label="Current prescribed medicines">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Medicine</th>
                            <th scope="col">Dosage &amp; Freq</th>
                            <th scope="col">Duration</th>
                            <th scope="col">Pharmacy</th>
                            <th scope="col">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedConsultation.prescriptions.length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                                No medicines prescribed yet. Use the form above to upload medicines.
                              </td>
                            </tr>
                          ) : (
                            selectedConsultation.prescriptions.map((rx) => (
                              <tr key={rx.id}>
                                <td>
                                  <strong>{rx.medicine_name}</strong>
                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    {rx.instructions || 'Take as directed'}
                                  </div>
                                </td>
                                <td>
                                  {rx.dosage} • {rx.frequency}
                                </td>
                                <td>{rx.duration}</td>
                                <td>
                                  {rx.medicine_id ? (
                                    <span className="badge badge-success">
                                      Linked ({formatCurrency(Number(rx.catalog_unit_price ?? rx.unit_price))})
                                    </span>
                                  ) : (
                                    <span className="badge badge-neutral">Custom</span>
                                  )}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    aria-label={`Remove ${rx.medicine_name}`}
                                    onClick={() =>
                                      setRxToDelete({
                                        consultationId: selectedConsultation.id,
                                        rxId: rx.id,
                                        name: rx.medicine_name,
                                      })
                                    }
                                  >
                                    <Trash2 size={15} aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : null}

        {/* TAB 2: MY PATIENTS & ADMISSIONS */}
        {activeTab === 'patients' ? (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Assigned &amp; Visiting Patients</h2>
            </div>

            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Doctor patients table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Patient</th>
                    <th scope="col">Demographics</th>
                    <th scope="col">Allergies</th>
                    <th scope="col">Admission / Bed Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.full_name}</strong>
                        <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {p.mrn} • {p.phone}
                        </div>
                      </td>
                      <td>
                        {p.age} yrs • {p.gender} • <strong>{p.blood_group}</strong>
                      </td>
                      <td>{p.allergies}</td>
                      <td>
                        {p.active_admission_id ? (
                          <div>
                            <StatusBadge status="Admitted" />{' '}
                            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                              {p.ward_name} — Room {p.room_number} (Bed {p.bed_number})
                            </span>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {p.admission_reason}
                            </div>
                          </div>
                        ) : (
                          <StatusBadge status="Outpatient" />
                        )}
                      </td>
                      <td>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPatientRecord(p.id)}>
                          Open Full Record
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* TAB 3: PHARMACY CATALOG */}
        {activeTab === 'pharmacy' ? (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Hospital Pharmacy Formulary &amp; Stock</h2>
            </div>
            <search>
              <form onSubmit={(e) => e.preventDefault()} className="field">
                <label htmlFor="doc-med-search">Filter medicines</label>
                <input
                  id="doc-med-search"
                  type="search"
                  placeholder="Search by medicine name, generic, or category..."
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                />
              </form>
            </search>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Pharmacy inventory">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">SKU</th>
                    <th scope="col">Medicine</th>
                    <th scope="col">Category</th>
                    <th scope="col">Form &amp; Strength</th>
                    <th scope="col">Unit Price</th>
                    <th scope="col">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMedicines.map((m) => (
                    <tr key={m.id}>
                      <td className="mono">{m.sku}</td>
                      <td>
                        <strong>{m.name}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{m.generic_name}</div>
                      </td>
                      <td>{m.category}</td>
                      <td>
                        {m.form} • {m.strength}
                      </td>
                      <td>{formatCurrency(m.unit_price)}</td>
                      <td>
                        <span className={`badge ${m.stock_qty > 0 ? 'badge-success' : 'badge-danger'}`}>
                          {m.stock_qty} units
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
      </main>

      {/* Full Patient Record Dialog */}
      <dialog
        ref={patientDialogRef}
        className="cp-dialog"
        aria-labelledby={patientDialogTitleId}
        onCancel={(e) => {
          e.preventDefault();
          setPatientModalData(null);
        }}
      >
        {patientModalData ? (
          <>
            <div className="dialog-head">
              <h1 id={patientDialogTitleId}>
                Patient Record — {patientModalData.patient.full_name} ({patientModalData.patient.mrn})
              </h1>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close patient record"
                onClick={() => setPatientModalData(null)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="dialog-body stack">
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-label">Age / Gender / Blood</div>
                  <div className="kv-value">
                    {patientModalData.patient.age} yrs • {patientModalData.patient.gender} •{' '}
                    {patientModalData.patient.blood_group}
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Contact</div>
                  <div className="kv-value" style={{ fontSize: '0.88rem' }}>
                    {patientModalData.patient.phone}
                    <div style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{patientModalData.patient.email}</div>
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Emergency Contact</div>
                  <div className="kv-value" style={{ fontSize: '0.88rem' }}>
                    {patientModalData.patient.emergency_contact_name}
                    <div style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                      {patientModalData.patient.emergency_contact_phone}
                    </div>
                  </div>
                </div>
              </div>

              <div className="alert alert-danger">
                <strong>Allergies:</strong> {patientModalData.patient.allergies}
              </div>

              <div className="kv-item">
                <div className="kv-label">Medical History</div>
                <div className="kv-value" style={{ fontWeight: 500 }}>
                  {patientModalData.patient.medical_history}
                </div>
              </div>

              {patientModalData.patient.active_admission ? (
                <div className="alert alert-info">
                  <strong>Currently Admitted:</strong> {patientModalData.patient.active_admission.ward_name} • Room{' '}
                  {patientModalData.patient.active_admission.room_number} (Bed{' '}
                  {patientModalData.patient.active_admission.bed_number}) — Admitted{' '}
                  {formatDateTime(patientModalData.patient.active_admission.admission_date)}
                </div>
              ) : null}

              <div>
                <h2 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
                  Past &amp; Upcoming Consultations ({patientModalData.consultations.length})
                </h2>
                <div className="stack">
                  {patientModalData.consultations.map((c) => (
                    <div key={c.id} className="kv-item">
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <strong>
                          {c.consultation_code} — {c.doctor_name}
                        </strong>
                        <StatusBadge status={c.status} />
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        {formatDateTime(c.scheduled_at)} • Diagnosis: <strong>{c.diagnosis || 'Pending'}</strong>
                      </div>
                      {c.prescriptions.length > 0 ? (
                        <div style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>
                          Rx: {c.prescriptions.map((r) => `${r.medicine_name} (${r.dosage})`).join(', ')}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="dialog-foot">
              <button type="button" className="btn btn-secondary" autoFocus onClick={() => setPatientModalData(null)}>
                Close
              </button>
            </div>
          </>
        ) : null}
      </dialog>

      <ConfirmDialog
        open={Boolean(rxToDelete)}
        title="Remove Prescribed Medicine?"
        message={
          rxToDelete
            ? `Remove "${rxToDelete.name}" from this consultation's prescription? The patient will no longer see it.`
            : ''
        }
        confirmLabel="Remove Medicine"
        danger
        busy={deletingRx}
        onConfirm={confirmDeletePrescription}
        onCancel={() => setRxToDelete(null)}
      />

      <PrescriptionDocModal consultation={previewConsultation} onClose={() => setPreviewConsultation(null)} />
    </div>
  );
}
