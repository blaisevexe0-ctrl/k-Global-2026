import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDate, statusLabel } from '../../lib/api.js';
import { Alert, EmptyState, PageLoader, StatusBadge } from '../../components/UI.jsx';

const FILTERS = ['all', 'submitted', 'under_review', 'shortlisted', 'final_evaluation', 'passed', 'not_selected'];

export default function DashboardApplications() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    api('/applicant/applications')
      .then((data) => setApplications(data.applications || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader label="Loading applications" />;

  const visible = filter === 'all' ? applications : applications.filter((a) => a.status === filter);

  return (
    <>
      <SEO title="My applications" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">My applications</p>
          <h1 className="display-sm">Application history</h1>
        </div>
        <Link className="btn btn-primary" to="/apply">
          New application
        </Link>
      </div>
      <Alert tone="error">{error}</Alert>

      <div className="filter-row filter-row-wrap">
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip ${filter === value ? 'is-active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {value === 'all' ? 'All' : statusLabel(value)}
          </button>
        ))}
      </div>

      {visible.length ? (
        <div className="app-cards">
          {visible.map((application) => (
            <Link key={application.id} to={`/dashboard/applications/${application.id}`} className="app-card">
              <div className="app-card-top">
                <span className="mono-label">{application.preferredCategory}</span>
                <StatusBadge status={application.status}>{statusLabel(application.status)}</StatusBadge>
              </div>
              <h3>{application.auditionTitle}</h3>
              <p className="muted small">
                Submitted {formatDate(application.submittedAt)} · {application.media.length} file(s)
              </p>
              <span className="link-quiet">Open application →</span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Nothing here yet"
          description={filter === 'all' ? 'You have not submitted an application.' : `No applications with the status "${statusLabel(filter)}".`}
          action={
            <Link className="btn btn-primary" to="/auditions">
              Find an audition
            </Link>
          }
        />
      )}
    </>
  );
}
