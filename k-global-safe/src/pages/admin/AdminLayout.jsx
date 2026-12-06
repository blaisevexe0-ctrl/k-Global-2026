import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth.jsx';

const GROUPS = [
  {
    label: 'Overview',
    links: [
      { to: '/admin', label: 'Dashboard', end: true },
      { to: '/admin/applications', label: 'Applications' },
      { to: '/admin/auditions', label: 'Auditions' },
    ],
  },
  {
    label: 'Website',
    links: [
      { to: '/admin/homepage', label: 'Homepage' },
      { to: '/admin/pages', label: 'Pages' },
      { to: '/admin/artists', label: 'Artists' },
      { to: '/admin/news', label: 'News & notice' },
      { to: '/admin/faqs', label: 'FAQ' },
      { to: '/admin/media', label: 'Media library' },
    ],
  },
  {
    label: 'Company',
    links: [
      { to: '/admin/users', label: 'Users' },
      { to: '/admin/contact', label: 'Inquiries' },
      { to: '/admin/settings', label: 'Website settings' },
    ],
  },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const signOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <section className="section">
      <div className="shell shell-wide">
        <div className="dash dash-admin">
          <aside className="dash-side">
            <div className="dash-identity">
              <span className="avatar avatar-admin" aria-hidden="true">K</span>
              <div>
                <p className="dash-name">Administrator</p>
                <p className="muted xsmall">{user?.email}</p>
              </div>
            </div>
            <nav className="dash-nav" aria-label="Admin dashboard">
              {GROUPS.map((group) => (
                <div key={group.label} className="dash-group">
                  <p className="mono-label dash-group-label">{group.label}</p>
                  {group.links.map((link) => (
                    <NavLink
                      key={link.to}
                      to={link.to}
                      end={link.end}
                      className={({ isActive }) => `dash-link ${isActive ? 'is-active' : ''}`}
                    >
                      {link.label}
                    </NavLink>
                  ))}
                </div>
              ))}
              <NavLink to="/dashboard" className="dash-link">
                My applicant view
              </NavLink>
              <button type="button" className="dash-link dash-link-button" onClick={signOut}>
                Sign out
              </button>
            </nav>
          </aside>
          <div className="dash-main">
            <Outlet />
          </div>
        </div>
      </div>
    </section>
  );
}
