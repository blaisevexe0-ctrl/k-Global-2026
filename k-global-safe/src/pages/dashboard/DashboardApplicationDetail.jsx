import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDate, formatDateTime, statusLabel } from '../../lib/api.js';
import { Alert, PageLoader, StatusBadge } from '../../components/UI.jsx';

const KIND_LABEL = {
  profile_photo: 'Profile photo',
  full_body: 'Full-body photo',
  audition_video: 'Audition video',
  vocal_video: 'Vocal video',
  dance_video: 'Dance video',
  rap_video: 'Rap video',
  other: 'Supporting media',
};

export default function DashboardApplicationDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const justSubmitted = params.get('submitted') === '1';
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/applicant/applications/${id}`)
      .then((data) => setApplication(data.application))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <PageLoader label="Loading application" />;
  if (error) {
    return (
      <>
        <Alert tone="error">{error}</Alert>
        <Link className="btn btn-ghost" to="/dashboard/applications">
          Back to applications
        </Link>
      </>
    );
  }
  if (!application) return null;

  return (
    <>
      <SEO title={`Application — ${application.auditionTitle}`} />
      <div className="dash-head">
        <div>
          <Link className="link-quiet" to="/dashboard/applications">
            ← All applications
          </Link>
          <h1 className="display-sm">{application.auditionTitle}</h1>
          <p className="muted small">
            Submitted {formatDateTime(application.submittedAt)} · Reference {application.id.slice(0, 8).toUpperCase()}
          </p>
        </div>
        <StatusBadge status={application.status}>{statusLabel(application.status)}</StatusBadge>
      </div>

      <Alert tone="success">{justSubmitted ? 'Application received. Our panel will review your submission and update the status here.' : ''}</Alert>

      <div className="detail-grid">
        <div className="panel">
          <h2 className="panel-title">Applicant details</h2>
          <dl className="review-list">
            <div>
              <dt>Full legal name</dt>
              <dd>{application.fullName}</dd>
            </div>
            <div>
              <dt>Stage name</dt>
              <dd>{application.stageName || '—'}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{application.dateOfBirth ? formatDate(application.dateOfBirth) : '—'}</dd>
            </div>
            <div>
              <dt>Gender</dt>
              <dd>{application.gender}</dd>
            </div>
            <div>
              <dt>Nationality</dt>
              <dd>{application.nationality}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{[application.city, application.country].filter(Boolean).join(', ')}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{application.email}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{application.phone}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{application.preferredCategory}</dd>
            </div>
          </dl>
        </div>

        <div className="panel">
          <h2 className="panel-title">Status timeline</h2>
          <ol className="timeline">
            {application.history.map((entry, index) => (
              <li key={`${entry.status}-${index}`}>
                <span className="timeline-dot" aria-hidden="true" />
                <div>
                  <p className="record-title">{statusLabel(entry.status)}</p>
                  <p className="muted xsmall">{formatDateTime(entry.at)}</p>
                  {entry.note ? <p className="small">{entry.note}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Private media</h2>
        <p className="muted xsmall">Only you and the K-GLOBAL audition panel can open these files.</p>
        <div className="media-grid">
          {application.media.map((item) => (
            <figure key={item.id} className="media-card">
              {item.mimeType?.startsWith('image/') ? (
                <img src={item.url} alt={item.name} loading="lazy" />
              ) : item.mimeType?.startsWith('video/') ? (
                <video src={item.url} controls preload="metadata" />
              ) : (
                <div className="media-fallback">{item.name}</div>
              )}
              <figcaption>
                <span className="mono-label">{KIND_LABEL[item.kind] || item.kind}</span>
                <span className="muted xsmall">{item.name}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </>
  );
}
