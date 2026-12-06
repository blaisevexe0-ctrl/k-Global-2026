import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDateTime } from '../../lib/api.js';
import { Alert, EmptyState, PageLoader } from '../../components/UI.jsx';

export default function DashboardNotifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () =>
    api('/applicant/notifications')
      .then((data) => setItems(data.notifications || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const markAll = async () => {
    try {
      await api('/applicant/notifications/read', { method: 'POST', body: {} });
      setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <PageLoader label="Loading notifications" />;

  return (
    <>
      <SEO title="Notifications" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Notifications</p>
          <h1 className="display-sm">Updates & alerts</h1>
        </div>
        <button type="button" className="btn btn-ghost" onClick={markAll} disabled={!items.some((item) => !item.read)}>
          Mark all as read
        </button>
      </div>
      <Alert tone="error">{error}</Alert>

      {items.length ? (
        <ul className="record-list panel">
          {items.map((item) => (
            <li key={item.id} className={`record ${item.read ? '' : 'is-unread'}`}>
              <div>
                <p className="record-title">{item.title}</p>
                <p className="muted small">{item.body}</p>
                <p className="muted xsmall">{formatDateTime(item.createdAt)}</p>
              </div>
              {item.link ? (
                <Link className="link-quiet" to={item.link}>
                  Open
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No notifications" description="Status changes and announcements will appear here." />
      )}
    </>
  );
}
