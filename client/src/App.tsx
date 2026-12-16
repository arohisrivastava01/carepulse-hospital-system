import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { AuthPage } from './pages/AuthPage';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { PatientDashboard } from './pages/PatientDashboard';

function RoleRouter() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main
        style={{
          minBlockSize: '100dvh',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="card">Restoring CarePulse session...</div>
      </main>
    );
  }

  if (!user) return <AuthPage />;
  if (user.role === 'patient') return <PatientDashboard />;
  if (user.role === 'doctor') return <DoctorDashboard />;
  return <AdminDashboard />;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RoleRouter />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
