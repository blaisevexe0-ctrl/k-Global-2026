import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth.jsx';

const LINKS = [
  { to: '/dashboard', label: 'Overview', end: true },
  { to: '/dashboard/applications', label: 'My applications' },
  { to: '/dashboard/notifications', label: 'Notifications' },
  { to: '/dashboard/profile', label: 'Profile' },
  { to: '/dashboard/settings', label: 'Account settings' },
];

export default function DashboardLayout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const signOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <section className="section">
      <div className="shell">
        <div className="dash">
          <aside className="dash-side">
            <div className="dash-identity">
              <span className="avatar" aria-hidden="true">
                {(user?.fullName || user?.email || 'A').slice(0, 1).toUpperCase()}
              </span>
              <div>
                <p className="dash-name">{user?.fullName || 'Applicant'}</p>
                <p className="muted xsmall">{user?.email}</p>
              </div>
            </div>
            <nav className="dash-nav" aria-label="Applicant dashboard">
              {LINKS.map((link) => (
                <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => `dash-link ${isActive ? 'is-active' : ''}`}>
                  {link.label}
                </NavLink>
              ))}
              {isAdmin ? (
                <NavLink to="/admin" className="dash-link dash-link-admin">
                  Admin dashboard →
                </NavLink>
              ) : null}
              <button type="button" className="dash-link dash-link-button" onClick={signOut}>
                Sign out
              </button>
            </nav>
            {!user?.emailVerified ? (
              <p className="dash-note">
                Your email is not verified yet. Verify it to receive status updates.
              </p>
            ) : null}
          </aside>
          <div className="dash-main">
            <Outlet />
          </div>
        </div>
      </div>
    </section>
  );
}
