import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDate, statusLabel } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, EmptyState, PageLoader, StatusBadge } from '../../components/UI.jsx';

export default function DashboardHome() {
  const { user } = useAuth();
  const [data, setData] = useState({ applications: [], notifications: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/applicant/applications'), api('/applicant/notifications')])
      .then(([apps, notes]) => {
        setData({ applications: apps.applications || [], notifications: (notes.notifications || []).slice(0, 5) });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader label="Loading your dashboard" />;

  const active = data.applications.filter((a) => !['not_selected', 'passed'].includes(a.status));

  return (
    <>
      <SEO title="Applicant dashboard" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Applicant dashboard</p>
          <h1 className="display-sm">Hello, {user?.fullName?.split(' ')[0] || 'applicant'}.</h1>
          <p className="muted">Track every K-GLOBAL application, status change and private upload in one place.</p>
        </div>
        <Link className="btn btn-primary" to="/apply">
          New application
        </Link>
      </div>

      <Alert tone="error">{error}</Alert>

      <div className="stat-grid">
        <div className="stat">
          <span className="stat-value">{data.applications.length}</span>
          <span className="stat-label">Total applications</span>
        </div>
        <div className="stat">
          <span className="stat-value">{active.length}</span>
          <span className="stat-label">In progress</span>
        </div>
        <div className="stat">
          <span className="stat-value">{data.notifications.filter((n) => !n.read).length}</span>
          <span className="stat-label">Unread notices</span>
        </div>
        <div className="stat">
          <span className="stat-value">{user?.emailVerified ? 'Verified' : 'Pending'}</span>
          <span className="stat-label">Email status</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Recent applications</h2>
          <Link className="link-quiet" to="/dashboard/applications">
            View all
          </Link>
        </div>
        {data.applications.length ? (
          <ul className="record-list">
            {data.applications.slice(0, 4).map((application) => (
              <li key={application.id} className="record">
                <div>
                  <Link className="record-title" to={`/dashboard/applications/${application.id}`}>
                    {application.auditionTitle}
                  </Link>
                  <p className="muted xsmall">
                    {application.preferredCategory} · submitted {formatDate(application.submittedAt)}
                  </p>
                </div>
                <StatusBadge status={application.status}>{statusLabel(application.status)}</StatusBadge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No applications yet"
            description="Browse open auditions and submit your first application."
            action={
              <Link className="btn btn-primary" to="/auditions">
                Browse auditions
              </Link>
            }
          />
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Notifications</h2>
          <Link className="link-quiet" to="/dashboard/notifications">
            All notifications
          </Link>
        </div>
        {data.notifications.length ? (
          <ul className="record-list">
            {data.notifications.map((note) => (
              <li key={note.id} className={`record ${note.read ? '' : 'is-unread'}`}>
                <div>
                  <p className="record-title">{note.title}</p>
                  <p className="muted xsmall">{note.body}</p>
                </div>
                <span className="muted xsmall">{formatDate(note.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">No notifications yet.</p>
        )}
      </div>
    </>
  );
}
