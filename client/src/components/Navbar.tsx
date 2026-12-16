import { LogOut } from 'lucide-react';
import type { AuthUser } from '../types';

export interface NavTab {
  id: string;
  label: string;
}

interface NavbarProps {
  user: AuthUser;
  tabs: NavTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onLogout: () => void;
}

export function Navbar({ user, tabs, activeTab, onTabChange, onLogout }: NavbarProps) {
  return (
    <header className="site-header no-print">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="header-inner">
        <div className="brand-lockup">
          <img
            src="/logo.png"
            alt=""
            className="brand-logo"
            width={40}
            height={40}
          />
          <div>
            <div className="brand-title">MediFlow360</div>
            <span className="brand-subtitle">Consultations, Pharmacy &amp; Bed Operations</span>
          </div>
        </div>

        <nav aria-label="Primary">
          <ul className="nav-tabs">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <button
                  type="button"
                  className="nav-tab-btn"
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                  onClick={() => onTabChange(tab.id)}
                >
                  {tab.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="user-menu">
          <span className="role-pill">{user.role}</span>
          <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{user.fullName}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
