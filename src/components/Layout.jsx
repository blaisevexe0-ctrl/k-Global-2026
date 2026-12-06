import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';

const NAV = [
  { to: '/', label: 'HOME', end: true },
  { to: '/about', label: 'ABOUT US' },
  { to: '/auditions', label: 'AUDITION' },
  { to: '/artists', label: 'ARTISTS' },
  { to: '/news', label: 'NEWS' },
  { to: '/notice', label: 'NOTICE' },
  { to: '/contact', label: 'CONTACT' },
];

export function Brand({ light = false }) {
  const { settings } = useSite();
  return (
    <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label={`${settings.companyName} home`}>
      {settings.logoImage ? (
        <img src={settings.logoImage} alt={settings.companyName} className="brand-mark" />
      ) : (
        <span className="brand-mark" aria-hidden="true">
          K
        </span>
      )}
      <span className="brand-word">
        <strong>{settings.logoText || 'K-GLOBAL'}</strong>
        <em>{settings.companyName || 'K-GLOBAL ENTERTAINMENT'}</em>
      </span>
    </Link>
  );
}

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user, isAdmin, logout } = useAuth();
  const { settings } = useSite();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="shell header-inner">
        <Brand />
        <nav className="nav-main" aria-label="Primary">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-actions">
          {user ? (
            <>
              <Link className="nav-link nav-account" to={isAdmin ? '/admin' : '/dashboard'}>
                {isAdmin ? 'ADMIN' : 'MY ACCOUNT'}
              </Link>
              <button type="button" className="nav-link nav-logout" onClick={handleLogout}>
                LOGOUT
              </button>
            </>
          ) : (
            <Link className="nav-link" to="/login">
              LOGIN
            </Link>
          )}
          <span className="nav-divider" aria-hidden="true" />
          <Link className="btn btn-primary btn-sm" to="/apply">
            APPLY NOW
          </Link>
        </div>
        <button
          type="button"
          className={`menu-toggle ${open ? 'is-open' : ''}`}
          aria-expanded={open}
          aria-label="Toggle navigation menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span />
          <span />
        </button>
      </div>
      {open ? (
        <div className="mobile-panel">
          <nav aria-label="Mobile">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                {item.label}
              </NavLink>
            ))}
            {user ? (
              <>
                <NavLink to={isAdmin ? '/admin' : '/dashboard'} className="nav-link">
                  {isAdmin ? 'ADMIN DASHBOARD' : 'MY DASHBOARD'}
                </NavLink>
                <button type="button" className="nav-link" onClick={handleLogout}>
                  LOGOUT
                </button>
              </>
            ) : (
              <NavLink to="/login" className="nav-link">
                LOGIN
              </NavLink>
            )}
            <Link className="btn btn-primary" to="/apply">
              APPLY NOW
            </Link>
            <a className="mobile-contact" href={`mailto:${settings.contactEmail}`}>
              {settings.contactEmail}
            </a>
          </nav>
        </div>
      ) : null}
    </header>
  );
}

export function Footer() {
  const { settings } = useSite();
  const socials = Object.entries(settings.social || {}).filter(([, url]) => url);
  return (
    <footer className="site-footer">
      <div className="shell footer-top">
        <div className="footer-brand">
          <Brand light />
          <p>{settings.footerNote}</p>
          <div className="social-row">
            {socials.map(([name, url]) => (
              <a key={name} href={url} target="_blank" rel="noreferrer noopener">
                {name}
              </a>
            ))}
          </div>
        </div>
        <div className="footer-cols">
          <div>
            <p className="mono-label">Company</p>
            <Link to="/about">About us</Link>
            <Link to="/artists">Artists</Link>
            <Link to="/news">News</Link>
            <Link to="/notice">Notice</Link>
          </div>
          <div>
            <p className="mono-label">Audition</p>
            <Link to="/auditions">Open auditions</Link>
            <Link to="/apply">Apply now</Link>
            <Link to="/contact">FAQ</Link>
            <Link to="/login">Applicant login</Link>
          </div>
          <div>
            <p className="mono-label">Contact</p>
            <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>
            {settings.contactPhone ? <a href={`tel:${settings.contactPhone.replace(/\s/g, '')}`}>{settings.contactPhone}</a> : null}
            <span>{settings.address}</span>
          </div>
        </div>
      </div>
      <div className="shell footer-bottom">
        <span>
          © {new Date().getFullYear()} {settings.companyName}. All rights reserved.
        </span>
        <span className="mono-label">K-GLOBAL AUDITION</span>
      </div>
    </footer>
  );
}

export default function Layout() {
  const { settings } = useSite();
  const { isAdmin } = useAuth();
  const location = useLocation();
  const maintenance = Boolean(settings.maintenance);

  useEffect(() => {
    if (location.hash) {
      const el = document.querySelector(location.hash);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [location.pathname, location.hash]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      {maintenance && !isAdmin ? <div className="notice-banner">{settings.maintenanceMessage}</div> : null}
      <main id="main">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
