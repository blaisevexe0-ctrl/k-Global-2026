import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api, formatDateTime } from '../../lib/api.js';
import { Alert, EmptyState, PageLoader } from '../../components/UI.jsx';

const STATUSES = ['new', 'read', 'archived'];

export default function AdminContact() {
  const [messages, setMessages] = useState([]);
  const [state, setState] = useState({ loading: true, error: '' });

  const load = () =>
    api('/admin/contact')
      .then((data) => setMessages(data.messages || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const patch = async (message, values) => {
    try {
      await api(`/admin/contact/${message.id}`, { method: 'PATCH', body: values });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  const remove = async (message) => {
    if (!window.confirm('Delete this inquiry?')) return;
    try {
      await api(`/admin/contact/${message.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  return (
    <>
      <SEO title="Contact inquiries" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Contact management</p>
          <h1 className="display-sm">Inquiries</h1>
        </div>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {state.loading ? (
        <PageLoader label="Loading inquiries" />
      ) : messages.length ? (
        <div className="record-stack">
          {messages.map((message) => (
            <article key={message.id} className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">{message.subject}</h2>
                  <p className="muted xsmall">
                    {message.name} · {message.email} · {formatDateTime(message.createdAt)}
                  </p>
                </div>
                <span className={`pill ${message.status === 'new' ? 'pill-live' : 'pill-draft'}`}>{message.status}</span>
              </div>
              <p className="small pre-line">{message.message}</p>
              <div className="row-actions">
                {STATUSES.filter((status) => status !== message.status).map((status) => (
                  <button key={status} type="button" className="btn btn-xs btn-ghost" onClick={() => patch(message, { status })}>
                    Mark {status}
                  </button>
                ))}
                <a className="btn btn-xs btn-ghost" href={`mailto:${message.email}`}>
                  Reply by email
                </a>
                <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(message)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No inquiries yet" description="Messages submitted through the contact form will appear here." />
      )}
    </>
  );
}
