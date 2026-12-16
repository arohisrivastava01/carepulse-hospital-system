import { useEffect, useState } from 'react';
import { Activity, BedDouble, ClipboardList, Pill, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { PublicDoctor } from '../types';

export function AuthPage() {
  const { login, registerPatient } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Patient registration state
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    age: '',
    gender: 'Female',
    bloodGroup: 'O+',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    allergies: '',
    medicalHistory: '',
    assignedDoctorId: '',
  });

  useEffect(() => {
    apiRequest<{ doctors: PublicDoctor[] }>('/api/auth/doctors-public')
      .then((res) => setDoctors(res.doctors))
      .catch(() => {});
  }, []);

  const fillDemo = (role: 'patient' | 'doctor' | 'admin') => {
    setMode('login');
    setErrorMsg('');
    if (role === 'patient') {
      setEmail('patient@carepulse.org');
      setPassword('Patient@123');
    } else if (role === 'doctor') {
      setEmail('dr.meera@carepulse.org');
      setPassword('Doctor@123');
    } else {
      setEmail('admin@carepulse.org');
      setPassword('Admin@123');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Welcome back, ${user.fullName}`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const user = await registerPatient({
        ...regForm,
        age: Number(regForm.age),
        assignedDoctorId: regForm.assignedDoctorId ? Number(regForm.assignedDoctorId) : undefined,
      });
      showToast(`Patient account created for ${user.fullName}`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div>
          <div className="row-wrap" style={{ marginBottom: '1.75rem' }}>
            <div
              className="brand-icon"
              style={{ background: 'rgba(255,255,255,0.16)', width: '2.75rem', height: '2.75rem' }}
              aria-hidden="true"
            >
              <Activity size={24} />
            </div>
            <div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>CarePulse Hospital System</div>
              <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
                Integrated Care, Pharmacy &amp; Inpatient Operations
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: '2rem', lineHeight: 1.2, marginBottom: '1rem' }}>
            Unified Healthcare Portal for Patients, Doctors &amp; Hospital Admins
          </h1>
          <p style={{ opacity: 0.88, maxWidth: '48ch', marginBottom: '2rem' }}>
            Manage online consultations, digital prescriptions, in-app pharmacy checkout with itemized receipts, and
            real-time ward/bed allotment from one role-secured workspace.
          </p>

          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.9rem' }}>
            <li className="row-wrap">
              <ClipboardList size={18} aria-hidden="true" />
              <span>Printable &amp; PDF-downloadable Clinical Prescriptions</span>
            </li>
            <li className="row-wrap">
              <Pill size={18} aria-hidden="true" />
              <span>Connected Pharmacy Ordering with UPI / Card / Net Banking</span>
            </li>
            <li className="row-wrap">
              <BedDouble size={18} aria-hidden="true" />
              <span>Live Ward, Room &amp; Bed Occupancy Dashboard</span>
            </li>
            <li className="row-wrap">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>Role-Based Access Control across Patient, Doctor &amp; Admin</span>
            </li>
          </ul>
        </div>

        <div style={{ fontSize: '0.82rem', opacity: 0.78 }}>
          Demo environment pre-seeded with Patient, Doctor, Admin, Ward/Bed, Consultation, Medicine, Order &amp;
          Receipt records.
        </div>
      </aside>

      <main className="auth-panel" id="main-content">
        <div className="auth-card">
          <div className="row-wrap" style={{ justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.35rem' }}>
              {mode === 'login' ? 'Sign In to CarePulse' : 'New Patient Registration'}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setErrorMsg('');
                setMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {mode === 'login' ? 'Register as Patient' : 'Back to Sign In'}
            </button>
          </div>

          {mode === 'login' ? (
            <>
              <div style={{ marginBottom: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Quick-Fill Demo Accounts (Click to test a role):
              </div>
              <div className="demo-pills">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('patient')}>
                  Patient Demo
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('doctor')}>
                  Doctor Demo
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('admin')}>
                  Admin Demo
                </button>
              </div>

              {errorMsg ? (
                <div className="alert alert-danger" role="alert" style={{ marginBottom: '1rem' }}>
                  {errorMsg}
                </div>
              ) : null}

              <form onSubmit={handleLogin}>
                <div className="field">
                  <label htmlFor="login-email">Email Address</label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@carepulse.org"
                  />
                  <span className="field-error">Enter a valid email address.</span>
                </div>

                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                  />
                  <span className="field-error">Password must be at least 6 characters.</span>
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              <div
                style={{
                  marginTop: '1.1rem',
                  padding: '0.85rem',
                  background: 'var(--bg-muted)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <strong>Seed Credentials:</strong>
                <div>Patient: <code>patient@carepulse.org</code> / <code>Patient@123</code></div>
                <div>Doctor: <code>dr.meera@carepulse.org</code> / <code>Doctor@123</code></div>
                <div>Admin: <code>admin@carepulse.org</code> / <code>Admin@123</code></div>
              </div>
            </>
          ) : (
            <form onSubmit={handleRegister}>
              {errorMsg ? (
                <div className="alert alert-danger" role="alert" style={{ marginBottom: '1rem' }}>
                  {errorMsg}
                </div>
              ) : null}

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reg-name">Full Name</label>
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-email">Email</label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-password">Password</label>
                  <input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-phone">Phone Number</label>
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-age">Age</label>
                  <input
                    id="reg-age"
                    type="number"
                    min={0}
                    max={125}
                    required
                    value={regForm.age}
                    onChange={(e) => setRegForm({ ...regForm, age: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-gender">Gender</label>
                  <select
                    id="reg-gender"
                    value={regForm.gender}
                    onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="reg-blood">Blood Group</label>
                  <select
                    id="reg-blood"
                    value={regForm.bloodGroup}
                    onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })}
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="reg-doc">Preferred Primary Doctor</label>
                  <select
                    id="reg-doc"
                    value={regForm.assignedDoctorId}
                    onChange={(e) => setRegForm({ ...regForm, assignedDoctorId: e.target.value })}
                  >
                    <option value="">Auto-assign available doctor</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.specialty})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="reg-address">Residential Address</label>
                <textarea
                  id="reg-address"
                  autoComplete="street-address"
                  required
                  value={regForm.address}
                  onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                />
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reg-ec-name">Emergency Contact Name</label>
                  <input
                    id="reg-ec-name"
                    type="text"
                    required
                    value={regForm.emergencyContactName}
                    onChange={(e) => setRegForm({ ...regForm, emergencyContactName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-ec-phone">Emergency Contact Phone</label>
                  <input
                    id="reg-ec-phone"
                    type="tel"
                    required
                    value={regForm.emergencyContactPhone}
                    onChange={(e) => setRegForm({ ...regForm, emergencyContactPhone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="reg-allergies">Known Allergies</label>
                  <input
                    id="reg-allergies"
                    type="text"
                    placeholder="e.g., Penicillin, None reported"
                    value={regForm.allergies}
                    onChange={(e) => setRegForm({ ...regForm, allergies: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-history">Medical History</label>
                  <input
                    id="reg-history"
                    type="text"
                    placeholder="e.g., Asthma, Hypertension"
                    value={regForm.medicalHistory}
                    onChange={(e) => setRegForm({ ...regForm, medicalHistory: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                {submitting ? 'Creating Patient Profile...' : 'Create Patient Account'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
