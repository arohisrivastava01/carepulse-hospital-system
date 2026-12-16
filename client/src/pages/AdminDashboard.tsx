import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  Building2,
  Download,
  PlusCircle,
  Printer,
  Receipt,
  Stethoscope,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Navbar, type NavTab } from '../components/Navbar';
import { ReceiptDocModal } from '../components/ReceiptDoc';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Bed, PharmacyOrder, Room } from '../types';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadReceiptPdf } from '../utils/pdf';

interface AdminOverview {
  bedStats: {
    total: number;
    available: number;
    occupied: number;
    maintenance: number;
  };
  counts: {
    patients: number;
    doctors: number;
    activeAdmissions: number;
    totalConsultations: number;
    pharmacyOrders: number;
    pharmacyRevenue: number;
  };
}

interface AdminDoctor {
  id: number;
  employee_code: string;
  full_name: string;
  email: string;
  phone: string;
  specialty: string;
  department: string;
  qualification: string;
  license_number: string;
  consultation_fee: number;
  active_admissions: number;
  upcoming_consultations: number;
}

interface AdminPatient {
  id: number;
  mrn: string;
  full_name: string;
  email: string;
  phone: string;
  age: number;
  gender: string;
  blood_group: string;
  assigned_doctor_name: string | null;
  active_admission_id: number | null;
  admission_date: string | null;
  bed_number: string | null;
  ward_name: string | null;
  room_number: string | null;
}

interface AdminConsultation {
  id: number;
  consultation_code: string;
  scheduled_at: string;
  consultation_type: string;
  status: string;
  patient_name: string;
  patient_mrn: string;
  doctor_name: string;
  doctor_specialty: string;
  diagnosis: string;
  medicine_count: number;
}

const TABS: NavTab[] = [
  { id: 'beds', label: 'Bed & Room Allotment' },
  { id: 'staff', label: 'Doctors & Patients' },
  { id: 'oversight', label: 'Consultations & Pharmacy' },
];

export function AdminDashboard() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('beds');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [doctors, setDoctors] = useState<AdminDoctor[]>([]);
  const [patients, setPatients] = useState<AdminPatient[]>([]);
  const [consultations, setConsultations] = useState<AdminConsultation[]>([]);
  const [orders, setOrders] = useState<PharmacyOrder[]>([]);

  const [bedFilter, setBedFilter] = useState<'All' | 'Available' | 'Occupied' | 'Maintenance'>('All');
  const [previewReceipt, setPreviewReceipt] = useState<PharmacyOrder | null>(null);

  // Admit / Allot Bed modal
  const [allotTarget, setAllotTarget] = useState<{ room: Room; bed: Bed } | null>(null);
  const [admitForm, setAdmitForm] = useState({
    patientId: '',
    doctorId: '',
    admissionDate: new Date().toISOString().slice(0, 16),
    reason: '',
    notes: '',
  });
  const [admitting, setAdmitting] = useState(false);
  const admitDialogRef = useRef<HTMLDialogElement>(null);
  const admitTitleId = useId();

  // Discharge confirmation
  const [dischargeTarget, setDischargeTarget] = useState<{
    admissionId: number;
    patientName: string;
    roomLabel: string;
  } | null>(null);
  const [discharging, setDischarging] = useState(false);

  // Add Room form
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [roomForm, setRoomForm] = useState({
    wardName: 'Surgical Ward B',
    roomNumber: '',
    roomType: 'Semi-Private',
    floor: '2',
    dailyRate: '4200',
    bedCount: '2',
  });
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Add Doctor form
  const [docFormOpen, setDocFormOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    fullName: '',
    email: '',
    password: 'Doctor@123',
    phone: '',
    specialty: '',
    department: '',
    qualification: 'MBBS, MD',
    licenseNumber: '',
    consultationFee: '700',
  });
  const [creatingDoc, setCreatingDoc] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, roomRes, docRes, patRes, consRes, ordRes] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ rooms: Room[] }>('/api/admin/rooms'),
        apiRequest<{ doctors: AdminDoctor[] }>('/api/admin/doctors'),
        apiRequest<{ patients: AdminPatient[] }>('/api/admin/patients'),
        apiRequest<{ consultations: AdminConsultation[] }>('/api/admin/consultations'),
        apiRequest<{ orders: PharmacyOrder[] }>('/api/admin/orders'),
      ]);
      setOverview(ovRes);
      setRooms(roomRes.rooms);
      setDoctors(docRes.doctors);
      setPatients(patRes.patients);
      setConsultations(consRes.consultations);
      setOrders(ordRes.orders);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const unAdmittedPatients = useMemo(
    () => patients.filter((p) => !p.active_admission_id),
    [patients]
  );

  useEffect(() => {
    const dialog = admitDialogRef.current;
    if (!dialog) return;
    if (allotTarget && !dialog.open) {
      setAdmitForm({
        patientId: unAdmittedPatients[0] ? String(unAdmittedPatients[0].id) : '',
        doctorId: doctors[0] ? String(doctors[0].id) : '',
        admissionDate: new Date().toISOString().slice(0, 16),
        reason: '',
        notes: '',
      });
      dialog.showModal();
    } else if (!allotTarget && dialog.open) {
      dialog.close();
    }
  }, [allotTarget, unAdmittedPatients, doctors]);

  const filteredRooms = useMemo(() => {
    if (bedFilter === 'All') return rooms;
    return rooms
      .map((r) => ({ ...r, beds: r.beds.filter((b) => b.status === bedFilter) }))
      .filter((r) => r.beds.length > 0);
  }, [rooms, bedFilter]);

  const handleAllotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allotTarget) return;
    setAdmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/admissions', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(admitForm.patientId),
          bedId: allotTarget.bed.id,
          doctorId: Number(admitForm.doctorId),
          admissionDate: admitForm.admissionDate.replace('T', ' ') + ':00',
          reason: admitForm.reason,
          notes: admitForm.notes,
        }),
      });
      showToast(res.message, 'success');
      setAllotTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not allot bed.', 'error');
    } finally {
      setAdmitting(false);
    }
  };

  const handleDischargeConfirm = async () => {
    if (!dischargeTarget) return;
    setDischarging(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/admissions/${dischargeTarget.admissionId}/discharge`,
        {
          method: 'POST',
          body: JSON.stringify({ notes: 'Discharged via Admin Bed Management' }),
        }
      );
      showToast(res.message, 'success');
      setDischargeTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to discharge patient.', 'error');
    } finally {
      setDischarging(false);
    }
  };

  const handleToggleBedMaintenance = async (bed: Bed) => {
    const nextStatus = bed.status === 'Maintenance' ? 'Available' : 'Maintenance';
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/beds/${bed.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(res.message, 'info');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update bed status.', 'error');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingRoom(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({
          wardName: roomForm.wardName,
          roomNumber: roomForm.roomNumber,
          roomType: roomForm.roomType,
          floor: Number(roomForm.floor),
          dailyRate: Number(roomForm.dailyRate),
          bedCount: Number(roomForm.bedCount),
        }),
      });
      showToast(res.message, 'success');
      setRoomFormOpen(false);
      setRoomForm((prev) => ({ ...prev, roomNumber: '' }));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add room.', 'error');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingDoc(true);
    try {
      const res = await apiRequest<{ message: string; employeeCode: string }>('/api/admin/doctors', {
        method: 'POST',
        body: JSON.stringify({
          ...docForm,
          consultationFee: Number(docForm.consultationFee),
        }),
      });
      showToast(`${res.message} (${res.employeeCode})`, 'success');
      setDocFormOpen(false);
      setDocForm({
        fullName: '',
        email: '',
        password: 'Doctor@123',
        phone: '',
        specialty: '',
        department: '',
        qualification: 'MBBS, MD',
        licenseNumber: '',
        consultationFee: '700',
      });
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add doctor.', 'error');
    } finally {
      setCreatingDoc(false);
    }
  };

  if (!user) return null;

  return (
    <div className="app-shell">
      <Navbar user={user} tabs={TABS} activeTab={activeTab} onTabChange={setActiveTab} onLogout={logout} />

      <main className="app-main" id="main-content" tabIndex={-1}>
        <div className="page-header">
          <div>
            <h1>Hospital Operations &amp; Bed Control</h1>
            <p className="page-subtitle">
              Real-time ward occupancy, patient admission/discharge, staff directory, and pharmacy receipts
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setActiveTab('beds');
                setRoomFormOpen((v) => !v);
              }}
            >
              <PlusCircle size={16} aria-hidden="true" />
              Add Room &amp; Beds
            </button>
          </div>
        </div>

        {overview ? (
          <div className="stats-grid">
            <div className="stat-card">
              <div>
                <div className="stat-label">Bed Occupancy</div>
                <div className="stat-value">
                  {overview.bedStats.occupied} / {overview.bedStats.total}
                </div>
                <div className="stat-hint">
                  {overview.bedStats.available} Available • {overview.bedStats.maintenance} Maintenance
                </div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <BedDouble size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Active Admissions</div>
                <div className="stat-value">{overview.counts.activeAdmissions}</div>
                <div className="stat-hint">{overview.counts.patients} Total Registered Patients</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <Users size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Medical Staff</div>
                <div className="stat-value">{overview.counts.doctors}</div>
                <div className="stat-hint">{overview.counts.totalConsultations} Consultations Logged</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <Stethoscope size={20} />
              </div>
            </div>

            <div className="stat-card">
              <div>
                <div className="stat-label">Pharmacy Revenue</div>
                <div className="stat-value" style={{ fontSize: '1.4rem' }}>
                  {formatCurrency(overview.counts.pharmacyRevenue)}
                </div>
                <div className="stat-hint">{overview.counts.pharmacyOrders} Paid Orders</div>
              </div>
              <div className="stat-icon" aria-hidden="true">
                <Receipt size={20} />
              </div>
            </div>
          </div>
        ) : null}

        {loading && !overview ? <div className="card">Loading hospital operations dashboard...</div> : null}

        {/* TAB 1: BED & ROOM ALLOTMENT */}
        {activeTab === 'beds' ? (
          <div className="stack">
            {roomFormOpen ? (
              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">Create New Room &amp; Beds</h2>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRoomFormOpen(false)}>
                    Close
                  </button>
                </div>
                <form onSubmit={handleCreateRoom}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="rm-ward">Ward Name</label>
                      <input
                        id="rm-ward"
                        type="text"
                        required
                        value={roomForm.wardName}
                        onChange={(e) => setRoomForm({ ...roomForm, wardName: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="rm-num">Room Number</label>
                      <input
                        id="rm-num"
                        type="text"
                        required
                        placeholder="e.g., SURG-208"
                        value={roomForm.roomNumber}
                        onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="rm-type">Room Type</label>
                      <select
                        id="rm-type"
                        value={roomForm.roomType}
                        onChange={(e) => setRoomForm({ ...roomForm, roomType: e.target.value })}
                      >
                        <option value="General">General</option>
                        <option value="Semi-Private">Semi-Private</option>
                        <option value="Private">Private</option>
                        <option value="ICU">ICU</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="rm-floor">Floor</label>
                      <input
                        id="rm-floor"
                        type="number"
                        min={1}
                        max={20}
                        required
                        value={roomForm.floor}
                        onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="rm-rate">Daily Rate (INR)</label>
                      <input
                        id="rm-rate"
                        type="number"
                        min={500}
                        required
                        value={roomForm.dailyRate}
                        onChange={(e) => setRoomForm({ ...roomForm, dailyRate: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="rm-beds">Number of Beds</label>
                      <input
                        id="rm-beds"
                        type="number"
                        min={1}
                        max={8}
                        required
                        value={roomForm.bedCount}
                        onChange={(e) => setRoomForm({ ...roomForm, bedCount: e.target.value })}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={creatingRoom}>
                    {creatingRoom ? 'Creating Room...' : 'Create Room & Beds'}
                  </button>
                </form>
              </section>
            ) : null}

            <div className="card">
              <div className="card-header" style={{ marginBottom: 0 }}>
                <h2 className="card-title">
                  <Building2 size={18} aria-hidden="true" />
                  Wards, Rooms &amp; Bed Allotment
                </h2>
                <div className="row-wrap" style={{ gap: '0.4rem' }}>
                  {(['All', 'Available', 'Occupied', 'Maintenance'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className={`btn btn-sm ${bedFilter === status ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setBedFilter(status)}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredRooms.map((room) => (
              <section key={room.id} className="card">
                <div className="card-header">
                  <div>
                    <div className="row-wrap">
                      <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                        {room.ward_name} — Room {room.room_number}
                      </h3>
                      <StatusBadge status={room.room_type} />
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      Floor {room.floor} • {formatCurrency(room.daily_rate)} / day
                    </div>
                  </div>
                </div>

                <div className="beds-grid">
                  {room.beds.map((bed) => (
                    <div key={bed.id} className={`bed-tile bed-${bed.status.toLowerCase()}`}>
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <strong className="mono">
                          {room.room_number} / {bed.bed_number}
                        </strong>
                        <StatusBadge status={bed.status} />
                      </div>

                      {bed.status === 'Occupied' ? (
                        <>
                          <div style={{ fontSize: '0.86rem' }}>
                            <strong>{bed.patient_name}</strong>{' '}
                            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              ({bed.patient_mrn})
                            </span>
                            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.2rem' }}>
                              Doctor: {bed.doctor_name}
                              <br />
                              Admitted: {formatDateTime(bed.admission_date)}
                              <br />
                              Reason: {bed.admission_reason}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              setDischargeTarget({
                                admissionId: bed.admission_id!,
                                patientName: bed.patient_name || 'Patient',
                                roomLabel: `${room.room_number} / ${bed.bed_number}`,
                              })
                            }
                          >
                            Discharge &amp; Release Bed
                          </button>
                        </>
                      ) : bed.status === 'Available' ? (
                        <>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            Ready for patient admission.
                          </div>
                          <div className="row-wrap">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setAllotTarget({ room, bed })}
                            >
                              Allot Bed
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleToggleBedMaintenance(bed)}
                            >
                              <Wrench size={14} aria-hidden="true" />
                              Maintenance
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            Under sanitation / equipment maintenance.
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleBedMaintenance(bed)}
                          >
                            Mark Available
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : null}

        {/* TAB 2: DOCTORS & PATIENTS */}
        {activeTab === 'staff' ? (
          <div className="stack">
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Doctors Directory ({doctors.length})</h2>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setDocFormOpen((v) => !v)}
                >
                  {docFormOpen ? 'Cancel' : '+ Add New Doctor'}
                </button>
              </div>

              {docFormOpen ? (
                <form onSubmit={handleCreateDoctor} style={{ marginBottom: '1.25rem' }}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="nd-name">Doctor Full Name</label>
                      <input
                        id="nd-name"
                        type="text"
                        required
                        placeholder="Dr. Full Name"
                        value={docForm.fullName}
                        onChange={(e) => setDocForm({ ...docForm, fullName: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-email">Email</label>
                      <input
                        id="nd-email"
                        type="email"
                        required
                        value={docForm.email}
                        onChange={(e) => setDocForm({ ...docForm, email: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-phone">Phone</label>
                      <input
                        id="nd-phone"
                        type="tel"
                        required
                        value={docForm.phone}
                        onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-spec">Specialty</label>
                      <input
                        id="nd-spec"
                        type="text"
                        required
                        placeholder="e.g., Neurology"
                        value={docForm.specialty}
                        onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-dept">Department</label>
                      <input
                        id="nd-dept"
                        type="text"
                        required
                        placeholder="e.g., Neurosciences"
                        value={docForm.department}
                        onChange={(e) => setDocForm({ ...docForm, department: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-qual">Qualification</label>
                      <input
                        id="nd-qual"
                        type="text"
                        required
                        value={docForm.qualification}
                        onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-lic">Medical License No</label>
                      <input
                        id="nd-lic"
                        type="text"
                        required
                        placeholder="MCI-NEUR-99102"
                        value={docForm.licenseNumber}
                        onChange={(e) => setDocForm({ ...docForm, licenseNumber: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="nd-pass">Initial Password</label>
                      <input
                        id="nd-pass"
                        type="text"
                        required
                        minLength={6}
                        value={docForm.password}
                        onChange={(e) => setDocForm({ ...docForm, password: e.target.value })}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={creatingDoc}>
                    {creatingDoc ? 'Adding Doctor...' : 'Create Doctor Account'}
                  </button>
                </form>
              ) : null}

              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Doctors directory">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Doctor</th>
                      <th scope="col">Specialty &amp; Dept</th>
                      <th scope="col">License</th>
                      <th scope="col">Fee</th>
                      <th scope="col">Workload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doctors.map((d) => (
                      <tr key={d.id}>
                        <td className="mono">{d.employee_code}</td>
                        <td>
                          <strong>{d.full_name}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {d.qualification} • {d.email}
                          </div>
                        </td>
                        <td>
                          {d.specialty}
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{d.department}</div>
                        </td>
                        <td className="mono">{d.license_number}</td>
                        <td>{formatCurrency(d.consultation_fee)}</td>
                        <td>
                          {d.upcoming_consultations} queued • {d.active_admissions} admitted
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Registered Patients ({patients.length})</h2>
              </div>
              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Patients directory">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">MRN</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Demographics</th>
                      <th scope="col">Primary Doctor</th>
                      <th scope="col">Admission / Bed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patients.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.mrn}</td>
                        <td>
                          <strong>{p.full_name}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {p.phone} • {p.email}
                          </div>
                        </td>
                        <td>
                          {p.age} yrs • {p.gender} • <strong>{p.blood_group}</strong>
                        </td>
                        <td>{p.assigned_doctor_name || 'Unassigned'}</td>
                        <td>
                          {p.active_admission_id ? (
                            <span className="badge badge-danger">
                              {p.ward_name} • {p.room_number}/{p.bed_number}
                            </span>
                          ) : (
                            <StatusBadge status="Outpatient" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}

        {/* TAB 3: CONSULTATIONS & PHARMACY OVERSIGHT */}
        {activeTab === 'oversight' ? (
          <div className="stack">
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Pharmacy Orders &amp; Payment Receipts ({orders.length})</h2>
              </div>
              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Pharmacy orders and receipts">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Receipt / Order</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Items</th>
                      <th scope="col">Payment Mode &amp; Txn</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong className="mono">{o.receipt_number}</strong>
                          <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {o.order_code} • {formatDateTime(o.paid_at)}
                          </div>
                        </td>
                        <td>
                          <strong>{o.patient_name}</strong>
                          <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {o.patient_mrn}
                          </div>
                        </td>
                        <td>
                          {o.items.map((i) => `${i.medicine_name} ×${i.quantity}`).join(', ')}
                        </td>
                        <td>
                          <span className="badge badge-info">{o.payment_mode}</span>
                          <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                            {o.transaction_id}
                          </div>
                        </td>
                        <td>
                          <strong>{formatCurrency(o.amount_paid)}</strong>
                        </td>
                        <td>
                          <div className="row-wrap">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setPreviewReceipt(o)}
                            >
                              <Printer size={14} aria-hidden="true" />
                              View
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => downloadReceiptPdf(o)}
                            >
                              <Download size={14} aria-hidden="true" />
                              PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">All Hospital Consultations ({consultations.length})</h2>
              </div>
              <div className="table-wrapper" tabIndex={0} role="region" aria-label="System consultations">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Doctor</th>
                      <th scope="col">Scheduled</th>
                      <th scope="col">Diagnosis</th>
                      <th scope="col">Rx Items</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consultations.map((c) => (
                      <tr key={c.id}>
                        <td className="mono">{c.consultation_code}</td>
                        <td>
                          <strong>{c.patient_name}</strong>{' '}
                          <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            ({c.patient_mrn})
                          </span>
                        </td>
                        <td>
                          {c.doctor_name}
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{c.doctor_specialty}</div>
                        </td>
                        <td>{formatDateTime(c.scheduled_at)}</td>
                        <td>{c.diagnosis || '—'}</td>
                        <td>{c.medicine_count}</td>
                        <td>
                          <StatusBadge status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}
      </main>

      {/* Bed Allotment / Admit Patient Dialog */}
      <dialog
        ref={admitDialogRef}
        className="cp-dialog cp-dialog-sm"
        aria-labelledby={admitTitleId}
        onCancel={(e) => {
          e.preventDefault();
          setAllotTarget(null);
        }}
      >
        {allotTarget ? (
          <>
            <div className="dialog-head">
              <h1 id={admitTitleId}>
                Allot Bed {allotTarget.room.room_number} / {allotTarget.bed.bed_number}
              </h1>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close allotment modal"
                onClick={() => setAllotTarget(null)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleAllotSubmit}>
              <div className="dialog-body">
                {unAdmittedPatients.length === 0 ? (
                  <div className="alert alert-warning">
                    All registered patients currently have active bed admissions. Discharge an existing patient or
                    register a new patient first.
                  </div>
                ) : (
                  <>
                    <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
                      <span>
                        <strong>{allotTarget.room.ward_name}</strong> ({allotTarget.room.room_type}) •{' '}
                        {formatCurrency(allotTarget.room.daily_rate)}/day
                      </span>
                    </div>

                    <div className="field">
                      <label htmlFor="allot-pat">Select Patient (Outpatients)</label>
                      <select
                        id="allot-pat"
                        required
                        value={admitForm.patientId}
                        onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })}
                      >
                        {unAdmittedPatients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name} ({p.mrn}) — {p.age}y {p.gender}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="allot-doc">Allotted Doctor</label>
                      <select
                        id="allot-doc"
                        required
                        value={admitForm.doctorId}
                        onChange={(e) => setAdmitForm({ ...admitForm, doctorId: e.target.value })}
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name} ({d.specialty})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="allot-date">Admission Date &amp; Time</label>
                      <input
                        id="allot-date"
                        type="datetime-local"
                        required
                        value={admitForm.admissionDate}
                        onChange={(e) => setAdmitForm({ ...admitForm, admissionDate: e.target.value })}
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="allot-reason">Admission Reason</label>
                      <input
                        id="allot-reason"
                        type="text"
                        required
                        placeholder="e.g., Post-op observation & cardiac telemetry"
                        value={admitForm.reason}
                        onChange={(e) => setAdmitForm({ ...admitForm, reason: e.target.value })}
                      />
                    </div>

                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="allot-notes">Ward Notes (Optional)</label>
                      <textarea
                        id="allot-notes"
                        value={admitForm.notes}
                        onChange={(e) => setAdmitForm({ ...admitForm, notes: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="dialog-foot">
                <button type="button" className="btn btn-secondary" onClick={() => setAllotTarget(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={admitting || unAdmittedPatients.length === 0}
                >
                  {admitting ? 'Allotting Bed...' : 'Confirm Bed Allotment'}
                </button>
              </div>
            </form>
          </>
        ) : null}
      </dialog>

      <ConfirmDialog
        open={Boolean(dischargeTarget)}
        title="Discharge Patient & Release Bed?"
        message={
          dischargeTarget
            ? `Confirm discharge for ${dischargeTarget.patientName} from bed ${dischargeTarget.roomLabel}? This will mark the admission Discharged and immediately release the bed back to Available.`
            : ''
        }
        confirmLabel="Discharge & Release Bed"
        danger
        busy={discharging}
        onConfirm={handleDischargeConfirm}
        onCancel={() => setDischargeTarget(null)}
      />

      <ReceiptDocModal order={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </div>
  );
}
