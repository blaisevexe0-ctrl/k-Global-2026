import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatBytes, formatDate, formatDateTime, statusLabel } from '../../lib/api.js';
import { Alert, Field, PageLoader, StatusBadge, useToast } from '../../components/UI.jsx';

const STATUSES = ['submitted', 'under_review', 'shortlisted', 'final_evaluation', 'passed', 'not_selected'];

const KIND_LABEL = {
  profile_photo: 'Profile photo',
  full_body: 'Full-body photo',
  audition_video: 'Audition video',
  vocal_video: 'Vocal video',
  dance_video: 'Dance video',
  rap_video: 'Rap video',
  other: 'Supporting media',
};

export default function AdminApplicationDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [application, setApplication] = useState(null);
  const [form, setForm] = useState({ status: '', internalNotes: '', note: '' });
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  useEffect(() => {
    api(`/admin/applications/${id}`)
      .then((data) => {
        const app = data.application;
        setApplication(app);
        setForm({ status: app.status, internalNotes: app.internalNotes || '', note: '' });
      })
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));
  }, [id]);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      const data = await api(`/admin/applications/${id}`, {
        method: 'PATCH',
        body: { status: form.status, internalNotes: form.internalNotes, note: form.note },
      });
      setApplication(data.application);
      setForm((prev) => ({ ...prev, note: '' }));
      toast?.push?.('Application updated');
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading application" />;
  if (!application) return <Alert tone="error">{state.error || 'Application not found.'}</Alert>;

  return (
    <>
      <SEO title={`Application · ${application.name || 'Applicant'}`} />
      <div className="dash-head">
        <div>
          <Link className="link-quiet xsmall" to="/admin/applications">
            ← All applications
          </Link>
          <h1 className="display-sm">{application.name}</h1>
          <p className="muted small">
            {application.audition} · submitted {formatDate(application.submittedAt)}
          </p>
        </div>
        <StatusBadge status={application.status}>{statusLabel(application.status)}</StatusBadge>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <div className="detail-grid">
        <div className="panel">
          <h2 className="panel-title">Applicant profile</h2>
          <dl className="data-list">
            {[
              ['Legal name', application.name],
              ['Stage name', application.stageName || '—'],
              ['Email', application.email],
              ['Phone', application.phone || '—'],
              ['Date of birth', application.dateOfBirth ? formatDate(application.dateOfBirth) : '—'],
              ['Gender', application.gender || '—'],
              ['Nationality', application.nationality || '—'],
              ['Country', application.country || '—'],
              ['City', application.city || '—'],
              ['Preferred category', application.preferredCategory || '—'],
            ].map(([label, value]) => (
              <div key={label} className="data-row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="panel">
          <h2 className="panel-title">Review</h2>
          <Field label="Status" htmlFor="review-status">
            <select
              id="review-status"
              className="input"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Private internal notes" htmlFor="review-notes">
            <textarea
              id="review-notes"
              className="input textarea"
              rows={4}
              value={form.internalNotes}
              onChange={(event) => setForm({ ...form, internalNotes: event.target.value })}
            />
          </Field>
          <Field label="Note for status history" htmlFor="review-note">
            <input
              id="review-note"
              className="input"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="e.g. Strong vocal range, invited to Seoul round"
            />
          </Field>
          <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
            {state.busy ? 'Saving…' : 'Update application'}
          </button>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Submitted media</h2>
        {application.media?.length ? (
          <div className="media-grid">
            {application.media.map((item) => (
              <figure key={item.id} className="media-card">
                {item.mimeType?.startsWith('video') ? (
                  <video src={item.url} controls preload="metadata" />
                ) : (
                  <a href={item.url} target="_blank" rel="noreferrer">
                    <img src={item.url} alt={KIND_LABEL[item.kind] || 'Applicant media'} loading="lazy" />
                  </a>
                )}
                <figcaption>
                  <span className="mono-label">{KIND_LABEL[item.kind] || item.kind}</span>
                  <span className="muted xsmall">
                    {item.name} · {formatBytes(item.sizeBytes)}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <p className="muted small">No media attached to this application.</p>
        )}
      </div>

      <div className="panel">
        <h2 className="panel-title">Status history</h2>
        {application.history?.length ? (
          <ol className="timeline">
            {application.history.map((entry, index) => (
              <li key={index} className="timeline-item">
                <StatusBadge status={entry.status}>{statusLabel(entry.status)}</StatusBadge>
                <p className="small">{entry.note || 'Status updated.'}</p>
                <span className="muted xsmall">{formatDateTime(entry.at)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted small">No history recorded yet.</p>
        )}
      </div>
    </>
  );
}
