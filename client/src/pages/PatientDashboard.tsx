import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarPlus,
  CreditCard,
  Download,
  FileText,
  Pill,
  Printer,
  Receipt,
  ShoppingCart,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Navbar, type NavTab } from '../components/Navbar';
import { PrescriptionDocModal } from '../components/PrescriptionDoc';
import { ReceiptDocModal } from '../components/ReceiptDoc';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Consultation, Medicine, PatientProfile, PharmacyOrder, PublicDoctor } from '../types';
import { formatCurrency, formatDateOnly, formatDateTime, getDefaultBookingDateTime } from '../utils/format';
import { downloadPrescriptionPdf, downloadReceiptPdf } from '../utils/pdf';

interface CartItem {
  medicineId: number;
  prescriptionId?: number | null;
  medicineName: string;
  unitPrice: number;
  stockQty: number;
  quantity: number;
  dosageInfo?: string;
}

const TABS: NavTab[] = [
  { id: 'profile', label: 'Profile & Admission' },
  { id: 'consultations', label: 'Consultations & Rx' },
  { id: 'pharmacy', label: 'Order Medicines' },
  { id: 'orders', label: 'Orders & Receipts' },
];

export function PatientDashboard() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [orders, setOrders] = useState<PharmacyOrder[]>([]);
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);

  // Modals
  const [previewConsultation, setPreviewConsultation] = useState<Consultation | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<PharmacyOrder | null>(null);

  // Edit profile
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    phone: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    allergies: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Book consultation
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState(() => ({
    doctorId: '',
    scheduledAt: getDefaultBookingDateTime(),
    consultationType: 'Online Video',
    chiefComplaint: '',
  }));
  const [bookingBusy, setBookingBusy] = useState(false);

  // Pharmacy cart & checkout
  const [medSearch, setMedSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeConsultationId, setActiveConsultationId] = useState<number | null>(null);
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Card' | 'Net Banking'>('UPI');
  const [upiId, setUpiId] = useState('patient@okaxis');
  const [cardNumber, setCardNumber] = useState('4532 •••• •••• 8841');
  const [cardExpiry, setCardExpiry] = useState('09/29');
  const [cardCvv, setCardCvv] = useState('428');
  const [bankName, setBankName] = useState('HDFC NetBanking');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, consRes, medRes, ordRes, docRes] = await Promise.all([
        apiRequest<{ profile: PatientProfile }>('/api/patient/profile'),
        apiRequest<{ consultations: Consultation[] }>('/api/patient/consultations'),
        apiRequest<{ medicines: Medicine[] }>('/api/pharmacy/medicines'),
        apiRequest<{ orders: PharmacyOrder[] }>('/api/patient/orders'),
        apiRequest<{ doctors: PublicDoctor[] }>('/api/auth/doctors-public'),
      ]);
      setProfile(profRes.profile);
      setProfileForm({
        phone: profRes.profile.phone,
        address: profRes.profile.address,
        emergencyContactName: profRes.profile.emergency_contact_name,
        emergencyContactPhone: profRes.profile.emergency_contact_phone,
        allergies: profRes.profile.allergies,
      });
      setDeliveryAddress(profRes.profile.address);
      setConsultations(consRes.consultations);
      setMedicines(medRes.medicines);
      setOrders(ordRes.orders);
      setDoctors(docRes.doctors);
      if (docRes.doctors.length > 0) {
        setBookingForm((prev) => (prev.doctorId ? prev : { ...prev, doctorId: String(docRes.doctors[0].id) }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load patient records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ profile: PatientProfile; message: string }>('/api/patient/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      setProfile(res.profile);
      setEditingProfile(false);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBookConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingBusy(true);
    try {
      const formattedTime = bookingForm.scheduledAt.replace('T', ' ') + ':00';
      const res = await apiRequest<{ consultationCode: string; message: string }>('/api/patient/consultations', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: Number(bookingForm.doctorId),
          scheduledAt: formattedTime,
          consultationType: bookingForm.consultationType,
          chiefComplaint: bookingForm.chiefComplaint,
        }),
      });
      showToast(`${res.message} (${res.consultationCode})`, 'success');
      setBookingOpen(false);
      setBookingForm((prev) => ({ ...prev, chiefComplaint: '' }));
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not book consultation.', 'error');
    } finally {
      setBookingBusy(false);
    }
  };

  const orderPrescribedMedicines = (consultation: Consultation) => {
    const orderable = consultation.prescriptions.filter((rx) => rx.medicine_id && (rx.stock_qty ?? 1) > 0);
    if (orderable.length === 0) {
      showToast('No pharmacy-linked medicines with available stock in this prescription.', 'info');
      return;
    }

    const nextCart: CartItem[] = orderable.map((rx) => ({
      medicineId: rx.medicine_id!,
      prescriptionId: rx.id,
      medicineName: rx.medicine_name,
      unitPrice: Number(rx.catalog_unit_price ?? rx.unit_price),
      stockQty: rx.stock_qty ?? 50,
      quantity: 1,
      dosageInfo: `${rx.dosage} • ${rx.frequency} (${rx.duration})`,
    }));

    setCart(nextCart);
    setActiveConsultationId(consultation.id);
    setActiveTab('pharmacy');
    showToast(`Added ${nextCart.length} prescribed medicine(s) from ${consultation.consultation_code} to cart.`, 'info');
  };

  const addCatalogMedicine = (med: Medicine) => {
    if (med.stock_qty <= 0) {
      showToast(`${med.name} is currently out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.medicineId === med.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: Math.min(med.stock_qty, updated[idx].quantity + 1) };
        return updated;
      }
      return [
        ...prev,
        {
          medicineId: med.id,
          medicineName: med.name,
          unitPrice: med.unit_price,
          stockQty: med.stock_qty,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (medicineId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.medicineId !== medicineId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.medicineId === medicineId ? { ...i, quantity: Math.min(i.stockQty, qty) } : i))
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('Add at least one medicine to checkout.', 'error');
      return;
    }

    let paymentDetails = '';
    if (paymentMode === 'UPI') {
      if (!upiId.includes('@')) {
        showToast('Enter a valid UPI ID (e.g., name@bank).', 'error');
        return;
      }
      paymentDetails = upiId.trim();
    } else if (paymentMode === 'Card') {
      if (cardNumber.trim().length < 8 || !cardExpiry.trim() || cardCvv.trim().length < 3) {
        showToast('Enter valid Card details.', 'error');
        return;
      }
      const digits = cardNumber.replace(/\D/g, '');
      paymentDetails = `Card ending ${digits.slice(-4) || '8841'}`;
    } else {
      paymentDetails = bankName;
    }

    setCheckoutBusy(true);
    try {
      const res = await apiRequest<{ order: PharmacyOrder; message: string }>('/api/pharmacy/orders', {
        method: 'POST',
        body: JSON.stringify({
          consultationId: activeConsultationId,
          items: cart.map((i) => ({
            medicineId: i.medicineId,
            prescriptionId: i.prescriptionId ?? null,
            quantity: i.quantity,
          })),
          paymentMode,
          paymentDetails,
          deliveryAddress,
        }),
      });

      showToast(res.message, 'success');
      setCart([]);
      setActiveConsultationId(null);
      await loadData();
      setPreviewReceipt(res.order);
      setActiveTab('orders');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed. Please retry.', 'error');
    } finally {
      setCheckoutBusy(false);
    }
  };

  if (!user) return null;

  return (
    <div className="app-shell">
      <Navbar user={user} tabs={TABS} activeTab={activeTab} onTabChange={setActiveTab} onLogout={logout} />

      <main className="app-main" id="main-content" tabIndex={-1}>
        <div className="page-header">
          <div>
            <h1>Patient Care Portal</h1>
            <p className="page-subtitle">
              {profile ? (
                <>
                  MRN <span className="mono">{profile.mrn}</span> • Assigned Physician:{' '}
                  <strong>{profile.assigned_doctor_name || 'Unassigned'}</strong>
                </>
              ) : (
                'Loading patient workspace...'
              )}
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setActiveTab('consultations');
                setBookingOpen((v) => !v);
              }}
            >
              <CalendarPlus size={16} aria-hidden="true" />
              Book Consultation
            </button>
          </div>
        </div>

        {loading && !profile ? (
          <div className="card">Loading patient details, consultations, and pharmacy records...</div>
        ) : null}

        {/* TAB 1: PROFILE & ADMISSION */}
        {activeTab === 'profile' && profile ? (
          <div className="stack">
            <div className="stats-grid">
              <div className="stat-card">
                <div>
                  <div className="stat-label">Care Status</div>
                  <div className="stat-value" style={{ fontSize: '1.25rem' }}>
                    {profile.active_admission ? 'In-Patient Admitted' : 'Outpatient'}
                  </div>
                  <div className="stat-hint">
                    {profile.active_admission
                      ? `${profile.active_admission.ward_name} • Room ${profile.active_admission.room_number} (${profile.active_admission.bed_number})`
                      : 'No active ward admission'}
                  </div>
                </div>
                <div className="stat-icon" aria-hidden="true">
                  <BedDouble size={20} />
                </div>
              </div>

              <div className="stat-card">
                <div>
                  <div className="stat-label">Consultations</div>
                  <div className="stat-value">{consultations.length}</div>
                  <div className="stat-hint">
                    {consultations.filter((c) => c.status === 'Scheduled').length} upcoming scheduled
                  </div>
                </div>
                <div className="stat-icon" aria-hidden="true">
                  <FileText size={20} />
                </div>
              </div>

              <div className="stat-card">
                <div>
                  <div className="stat-label">Pharmacy Orders</div>
                  <div className="stat-value">{orders.length}</div>
                  <div className="stat-hint">All receipts downloadable</div>
                </div>
                <div className="stat-icon" aria-hidden="true">
                  <Receipt size={20} />
                </div>
              </div>

              <div className="stat-card">
                <div>
                  <div className="stat-label">Blood Group</div>
                  <div className="stat-value">{profile.blood_group}</div>
                  <div className="stat-hint">
                    {profile.age} yrs • {profile.gender}
                  </div>
                </div>
                <div className="stat-icon" aria-hidden="true">
                  <UserCheck size={20} />
                </div>
              </div>
            </div>

            {profile.active_admission ? (
              <div className="alert alert-info">
                <BedDouble size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Current Ward Admission:</strong> {profile.active_admission.ward_name} — Room{' '}
                  <strong>{profile.active_admission.room_number}</strong> ({profile.active_admission.room_type}), Bed{' '}
                  <strong>{profile.active_admission.bed_number}</strong> • Allotted Doctor:{' '}
                  <strong>{profile.active_admission.doctor_name}</strong> • Admitted on{' '}
                  {formatDateTime(profile.active_admission.admission_date)}.
                  <div style={{ marginTop: '0.25rem', fontSize: '0.85rem' }}>
                    Reason: {profile.active_admission.reason}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Complete Patient Profile &amp; Medical Details</h2>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingProfile((v) => !v)}
                >
                  {editingProfile ? 'Cancel Edit' : 'Update Contact & Allergies'}
                </button>
              </div>

              {editingProfile ? (
                <form onSubmit={handleSaveProfile}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="p-phone">Phone Number</label>
                      <input
                        id="p-phone"
                        type="tel"
                        required
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="p-ec-name">Emergency Contact Name</label>
                      <input
                        id="p-ec-name"
                        type="text"
                        required
                        value={profileForm.emergencyContactName}
                        onChange={(e) => setProfileForm({ ...profileForm, emergencyContactName: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="p-ec-phone">Emergency Contact Phone</label>
                      <input
                        id="p-ec-phone"
                        type="tel"
                        required
                        value={profileForm.emergencyContactPhone}
                        onChange={(e) => setProfileForm({ ...profileForm, emergencyContactPhone: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="p-allergies">Allergies</label>
                      <input
                        id="p-allergies"
                        type="text"
                        value={profileForm.allergies}
                        onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="p-address">Residential Address</label>
                    <textarea
                      id="p-address"
                      required
                      value={profileForm.address}
                      onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </form>
              ) : (
                <div className="stack">
                  <div className="kv-grid">
                    <div className="kv-item">
                      <div className="kv-label">Full Name</div>
                      <div className="kv-value">{profile.full_name}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Medical Record No (MRN)</div>
                      <div className="kv-value mono">{profile.mrn}</div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Age / Gender / Blood</div>
                      <div className="kv-value">
                        {profile.age} yrs • {profile.gender} • {profile.blood_group}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Phone &amp; Email</div>
                      <div className="kv-value" style={{ fontSize: '0.88rem' }}>
                        {profile.phone}
                        <div style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{profile.email}</div>
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Emergency Contact</div>
                      <div className="kv-value" style={{ fontSize: '0.88rem' }}>
                        {profile.emergency_contact_name}
                        <div style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                          {profile.emergency_contact_phone}
                        </div>
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Primary Doctor</div>
                      <div className="kv-value" style={{ fontSize: '0.88rem' }}>
                        {profile.assigned_doctor_name || 'Unassigned'}
                        <div style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                          {profile.assigned_doctor_specialty || ''}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="kv-item">
                      <div className="kv-label">Residential Address</div>
                      <div className="kv-value" style={{ fontWeight: 500 }}>
                        {profile.address}
                      </div>
                    </div>
                    <div className="kv-item" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
                      <div className="kv-label" style={{ color: '#991b1b' }}>
                        Known Allergies
                      </div>
                      <div className="kv-value" style={{ color: '#7f1d1d' }}>
                        {profile.allergies}
                      </div>
                    </div>
                  </div>

                  <div className="kv-item">
                    <div className="kv-label">Medical History</div>
                    <div className="kv-value" style={{ fontWeight: 500 }}>
                      {profile.medical_history}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* TAB 2: CONSULTATIONS & PRESCRIPTIONS */}
        {activeTab === 'consultations' ? (
          <div className="stack">
            {bookingOpen ? (
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Schedule a New Consultation</h2>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBookingOpen(false)}>
                    Close
                  </button>
                </div>
                <form onSubmit={handleBookConsultation}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="book-doc">Consulting Doctor</label>
                      <select
                        id="book-doc"
                        required
                        value={bookingForm.doctorId}
                        onChange={(e) => setBookingForm({ ...bookingForm, doctorId: e.target.value })}
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name} — {d.specialty} ({formatCurrency(d.consultation_fee)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="book-date">Preferred Date &amp; Time</label>
                      <input
                        id="book-date"
                        type="datetime-local"
                        required
                        value={bookingForm.scheduledAt}
                        onChange={(e) => setBookingForm({ ...bookingForm, scheduledAt: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="book-type">Consultation Mode</label>
                      <select
                        id="book-type"
                        value={bookingForm.consultationType}
                        onChange={(e) => setBookingForm({ ...bookingForm, consultationType: e.target.value })}
                      >
                        <option value="Online Video">Online Video</option>
                        <option value="In-Person">In-Person</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="book-complaint">Chief Complaint / Symptoms</label>
                    <textarea
                      id="book-complaint"
                      required
                      placeholder="Describe your symptoms or reason for visit..."
                      value={bookingForm.chiefComplaint}
                      onChange={(e) => setBookingForm({ ...bookingForm, chiefComplaint: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={bookingBusy}>
                    {bookingBusy ? 'Booking...' : 'Confirm Appointment'}
                  </button>
                </form>
              </div>
            ) : null}

            {consultations.length === 0 ? (
              <div className="empty-state">
                No consultations found. Click <strong>Book Consultation</strong> above to schedule an appointment.
              </div>
            ) : (
              consultations.map((c) => (
                <article key={c.id} className="card">
                  <div className="card-header">
                    <div>
                      <div className="row-wrap">
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-primary)' }}>
                          {c.consultation_code}
                        </span>
                        <StatusBadge status={c.status} />
                        <StatusBadge status={c.consultation_type} />
                      </div>
                      <h2 style={{ fontSize: '1.1rem', margin: '0.35rem 0 0.1rem' }}>
                        {c.doctor_name} — <span style={{ fontWeight: 500 }}>{c.doctor_specialty}</span>
                      </h2>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        Scheduled: {formatDateTime(c.scheduled_at)}
                        {c.follow_up_date ? ` • Follow-up: ${formatDateOnly(c.follow_up_date)}` : ''}
                      </div>
                    </div>

                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewConsultation(c)}
                      >
                        <Printer size={15} aria-hidden="true" />
                        View / Print
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => downloadPrescriptionPdf(c)}
                      >
                        <Download size={15} aria-hidden="true" />
                        Download PDF
                      </button>
                      {c.prescriptions.some((rx) => rx.medicine_id) ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => orderPrescribedMedicines(c)}
                        >
                          <ShoppingCart size={15} aria-hidden="true" />
                          Order Medicines
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid-2" style={{ marginBottom: '1rem' }}>
                    <div className="kv-item">
                      <div className="kv-label">Chief Complaint</div>
                      <div className="kv-value" style={{ fontWeight: 500 }}>
                        {c.chief_complaint}
                      </div>
                    </div>
                    <div className="kv-item">
                      <div className="kv-label">Diagnosis</div>
                      <div className="kv-value">{c.diagnosis || 'Awaiting doctor review'}</div>
                    </div>
                  </div>

                  {c.doctor_notes || c.advice ? (
                    <div className="kv-item" style={{ marginBottom: '1rem' }}>
                      <div className="kv-label">Doctor Notes &amp; Medical Advice</div>
                      <div style={{ fontSize: '0.92rem', marginTop: '0.25rem' }}>
                        {c.doctor_notes ? <p style={{ marginBottom: '0.35rem' }}>{c.doctor_notes}</p> : null}
                        {c.advice ? (
                          <p style={{ margin: 0, color: 'var(--brand-primary)', fontWeight: 500 }}>
                            Advice: {c.advice}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  <h3 style={{ fontSize: '0.92rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
                    Prescribed Medicines ({c.prescriptions.length})
                  </h3>
                  {c.prescriptions.length === 0 ? (
                    <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0 }}>
                      No medicines prescribed yet.
                    </p>
                  ) : (
                    <div className="table-wrapper" tabIndex={0} role="region" aria-label="Prescribed medicines">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Medicine</th>
                            <th scope="col">Dosage</th>
                            <th scope="col">Frequency</th>
                            <th scope="col">Duration</th>
                            <th scope="col">Instructions</th>
                            <th scope="col">Pharmacy Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.prescriptions.map((rx) => (
                            <tr key={rx.id}>
                              <td>
                                <strong>{rx.medicine_name}</strong>
                                {rx.generic_name ? (
                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    {rx.generic_name}
                                  </div>
                                ) : null}
                              </td>
                              <td>{rx.dosage}</td>
                              <td>{rx.frequency}</td>
                              <td>{rx.duration}</td>
                              <td>{rx.instructions || 'Take as directed'}</td>
                              <td>
                                {rx.medicine_id ? (
                                  <span>
                                    {formatCurrency(Number(rx.catalog_unit_price ?? rx.unit_price))}{' '}
                                    <span className="badge badge-success">In Stock</span>
                                  </span>
                                ) : (
                                  <span className="badge badge-neutral">External</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        ) : null}

        {/* TAB 3: PHARMACY & CHECKOUT */}
        {activeTab === 'pharmacy' ? (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Pill size={18} aria-hidden="true" />
                  CarePulse Pharmacy Catalog
                </h2>
              </div>

              <search>
                <form onSubmit={(e) => e.preventDefault()} className="field">
                  <label htmlFor="med-search">Search medicines by name, generic, or category</label>
                  <input
                    id="med-search"
                    type="search"
                    placeholder="e.g., Telma, Cardiology, Paracetamol..."
                    value={medSearch}
                    onChange={(e) => setMedSearch(e.target.value)}
                  />
                </form>
              </search>

              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Medicine catalog">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Medicine</th>
                      <th scope="col">Price</th>
                      <th scope="col">Stock</th>
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMedicines.map((med) => (
                      <tr key={med.id}>
                        <td>
                          <strong>{med.name}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {med.generic_name} • {med.strength} ({med.form})
                          </div>
                        </td>
                        <td>{formatCurrency(med.unit_price)}</td>
                        <td>
                          <span className={`badge ${med.stock_qty > 0 ? 'badge-success' : 'badge-danger'}`}>
                            {med.stock_qty} left
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={med.stock_qty <= 0}
                            onClick={() => addCatalogMedicine(med)}
                          >
                            + Add
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <CreditCard size={18} aria-hidden="true" />
                  Order Cart &amp; Online Payment
                </h2>
                {cart.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setCart([]);
                      setActiveConsultationId(null);
                    }}
                  >
                    Clear Cart
                  </button>
                ) : null}
              </div>

              {cart.length === 0 ? (
                <div className="empty-state">
                  Your pharmacy cart is empty. Click <strong>Order Medicines</strong> on a consultation prescription or
                  add items from the catalog.
                </div>
              ) : (
                <form onSubmit={handleCheckout} className="stack">
                  <div className="table-wrapper" tabIndex={0} role="region" aria-label="Cart items">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Medicine</th>
                          <th scope="col">Qty</th>
                          <th scope="col">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cart.map((item) => (
                          <tr key={item.medicineId}>
                            <td>
                              <strong>{item.medicineName}</strong>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {formatCurrency(item.unitPrice)} / unit
                              </div>
                              {item.dosageInfo ? (
                                <div style={{ fontSize: '0.76rem', color: 'var(--brand-primary)' }}>
                                  Rx: {item.dosageInfo}
                                </div>
                              ) : null}
                            </td>
                            <td>
                              <div className="row-wrap" style={{ gap: '0.3rem', flexWrap: 'nowrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  aria-label={`Decrease ${item.medicineName} quantity`}
                                  onClick={() => updateCartQty(item.medicineId, item.quantity - 1)}
                                >
                                  -
                                </button>
                                <span style={{ minWidth: '1.5rem', textAlign: 'center', fontWeight: 700 }}>
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  aria-label={`Increase ${item.medicineName} quantity`}
                                  onClick={() => updateCartQty(item.medicineId, item.quantity + 1)}
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td>
                              <strong>{formatCurrency(item.unitPrice * item.quantity)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="kv-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kv-label" style={{ fontSize: '0.88rem' }}>
                      Order Total
                    </span>
                    <span style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--brand-primary)' }}>
                      {formatCurrency(cartTotal)}
                    </span>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="deliv-addr">Delivery Address</label>
                    <textarea
                      id="deliv-addr"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                    />
                  </div>

                  <fieldset
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.85rem',
                    }}
                  >
                    <legend style={{ fontWeight: 700, fontSize: '0.88rem', paddingInline: '0.35rem' }}>
                      Select Online Payment Mode (Sandbox)
                    </legend>
                    <div className="row-wrap" style={{ gap: '1.25rem', marginBottom: '0.75rem' }}>
                      {(['UPI', 'Card', 'Net Banking'] as const).map((mode) => (
                        <label
                          key={mode}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600 }}
                        >
                          <input
                            type="radio"
                            name="paymentMode"
                            value={mode}
                            checked={paymentMode === mode}
                            onChange={() => setPaymentMode(mode)}
                          />
                          {mode}
                        </label>
                      ))}
                    </div>

                    {paymentMode === 'UPI' ? (
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="pay-upi">UPI ID / VPA</label>
                        <input
                          id="pay-upi"
                          type="text"
                          required
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="yourname@okhdfcbank"
                        />
                      </div>
                    ) : null}

                    {paymentMode === 'Card' ? (
                      <div className="form-grid">
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="pay-card">Card Number</label>
                          <input
                            id="pay-card"
                            type="text"
                            autoComplete="cc-number"
                            required
                            value={cardNumber}
                            onChange={(e) => setCardNumber(e.target.value)}
                          />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="pay-exp">Expiry (MM/YY)</label>
                          <input
                            id="pay-exp"
                            type="text"
                            autoComplete="cc-exp"
                            required
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(e.target.value)}
                          />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="pay-cvv">CVV</label>
                          <input
                            id="pay-cvv"
                            type="password"
                            autoComplete="cc-csc"
                            required
                            maxLength={4}
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value)}
                          />
                        </div>
                      </div>
                    ) : null}

                    {paymentMode === 'Net Banking' ? (
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="pay-bank">Choose Bank</label>
                        <select id="pay-bank" value={bankName} onChange={(e) => setBankName(e.target.value)}>
                          <option value="HDFC NetBanking">HDFC Bank</option>
                          <option value="ICICI NetBanking">ICICI Bank</option>
                          <option value="SBI Online">State Bank of India</option>
                          <option value="Axis NetBanking">Axis Bank</option>
                        </select>
                      </div>
                    ) : null}
                  </fieldset>

                  <button type="submit" className="btn btn-primary" disabled={checkoutBusy}>
                    {checkoutBusy ? 'Processing Payment...' : `Pay ${formatCurrency(cartTotal)} & Place Order`}
                  </button>
                </form>
              )}
            </section>
          </div>
        ) : null}

        {/* TAB 4: ORDERS & RECEIPTS */}
        {activeTab === 'orders' ? (
          <div className="stack">
            {orders.length === 0 ? (
              <div className="empty-state">
                No pharmacy orders placed yet. Visit <strong>Order Medicines</strong> to purchase prescribed items.
              </div>
            ) : (
              orders.map((order) => (
                <article key={order.id} className="card">
                  <div className="card-header">
                    <div>
                      <div className="row-wrap">
                        <span className="mono" style={{ fontWeight: 700, color: 'var(--brand-primary)' }}>
                          {order.receipt_number}
                        </span>
                        <StatusBadge status={order.status} />
                        <span className="badge badge-info">{order.payment_mode}</span>
                      </div>
                      <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                        Order <span className="mono">{order.order_code}</span> • Txn{' '}
                        <span className="mono">{order.transaction_id}</span> • {formatDateTime(order.paid_at)}
                      </div>
                    </div>

                    <div className="row-wrap">
                      <span style={{ fontSize: '1.15rem', fontWeight: 800, marginRight: '0.5rem' }}>
                        {formatCurrency(order.amount_paid)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewReceipt(order)}
                      >
                        <Printer size={15} aria-hidden="true" />
                        View / Print Receipt
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => downloadReceiptPdf(order)}
                      >
                        <Download size={15} aria-hidden="true" />
                        Download PDF
                      </button>
                    </div>
                  </div>

                  <div className="table-wrapper" tabIndex={0} role="region" aria-label="Order items">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Medicine</th>
                          <th scope="col">Quantity</th>
                          <th scope="col">Unit Price</th>
                          <th scope="col">Line Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.items.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.medicine_name}</strong>
                            </td>
                            <td>{item.quantity}</td>
                            <td>{formatCurrency(item.unit_price)}</td>
                            <td>
                              <strong>{formatCurrency(item.line_total)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ))
            )}
          </div>
        ) : null}
      </main>

      <PrescriptionDocModal consultation={previewConsultation} onClose={() => setPreviewConsultation(null)} />
      <ReceiptDocModal order={previewReceipt} onClose={() => setPreviewReceipt(null)} />
    </div>
  );
}
