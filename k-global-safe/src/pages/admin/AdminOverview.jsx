import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDate, formatDateTime, statusLabel } from '../../lib/api.js';
import { Alert, PageLoader, StatusBadge } from '../../components/UI.jsx';

const LABELS = {
  users: 'Registered accounts',
  applicants: 'Applicants',
  applications: 'Applications',
  openAuditions: 'Open auditions',
  closedAuditions: 'Closed auditions',
  pending: 'Pending review',
  shortlisted: 'Shortlisted',
  passed: 'Passed',
  underReview: 'Under review',
  finalEvaluation: 'Final evaluation',
  notSelected: 'Not selected',
  artists: 'Artists',
  news: 'Articles',
  messages: 'Inquiries',
};

export default function AdminOverview() {
  const [overview, setOverview] = useState(null);
  const [applications, setApplications] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api('/admin/overview'),
      api('/admin/applications?limit=6'),
      api('/admin/notifications'),
    ])
      .then(([over, apps, notes]) => {
        setOverview(over);
        setApplications(apps.applications || []);
        setNotifications((notes.notifications || []).slice(0, 6));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader label="Loading dashboard" />;

  const stats = overview?.stats || {};

  return (
    <>
      <SEO title="Admin dashboard" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Administration</p>
          <h1 className="display-sm">Website control centre</h1>
          <p className="muted small">Every module below writes to the live database.</p>
        </div>
        <div className="head-actions">
          <a className="btn btn-ghost" href="/api/admin/applications/export.csv">
            Export applications
          </a>
          <Link className="btn btn-primary" to="/admin/auditions">
            Manage auditions
          </Link>
        </div>
      </div>

      <Alert tone="error">{error}</Alert>

      <div className="stat-grid">
        {Object.entries(stats).map(([key, value]) => (
          <div key={key} className="stat">
            <span className="stat-value">{value}</span>
            <span className="stat-label">{LABELS[key] || key.replace(/([A-Z])/g, ' $1')}</span>
          </div>
        ))}
      </div>

      <div className="detail-grid">
        <div className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Latest applications</h2>
            <Link className="link-quiet" to="/admin/applications">
              All applications
            </Link>
          </div>
          {applications.length ? (
            <ul className="record-list">
              {applications.map((application) => (
                <li key={application.id} className="record">
                  <div>
                    <Link className="record-title" to={`/admin/applications/${application.id}`}>
                      {application.name}
                    </Link>
                    <p className="muted xsmall">
                      {application.audition} · {application.country || '—'} · {formatDate(application.submittedAt)}
                    </p>
                  </div>
                  <StatusBadge status={application.status}>{statusLabel(application.status)}</StatusBadge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No applications have been submitted yet.</p>
          )}
        </div>

        <div className="panel">
          <h2 className="panel-title">Activity</h2>
          {notifications.length ? (
            <ul className="record-list">
              {notifications.map((note) => (
                <li key={note.id} className="record">
                  <div>
                    <p className="record-title">{note.title}</p>
                    <p className="muted xsmall">{note.body}</p>
                  </div>
                  <span className="muted xsmall">{formatDateTime(note.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No recorded activity yet.</p>
          )}
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Quick actions</h2>
        <div className="quick-grid">
          <Link className="quick" to="/admin/auditions">
            <span className="mono-label">Auditions</span>
            <strong>Create, publish and close rounds</strong>
          </Link>
          <Link className="quick" to="/admin/homepage">
            <span className="mono-label">Homepage</span>
            <strong>Edit hero copy and section order</strong>
          </Link>
          <Link className="quick" to="/admin/news">
            <span className="mono-label">News</span>
            <strong>Publish articles and notices</strong>
          </Link>
          <Link className="quick" to="/admin/settings">
            <span className="mono-label">Settings</span>
            <strong>Company details, SEO and maintenance</strong>
          </Link>
        </div>
      </div>
    </>
  );
}
