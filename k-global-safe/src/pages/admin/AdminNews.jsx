import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api, formatDate } from '../../lib/api.js';
import { Alert, EmptyState, Field, Modal, PageLoader, useToast } from '../../components/UI.jsx';

const BLANK = {
  title: '',
  excerpt: '',
  body: '',
  type: 'news',
  image: '',
  published: true,
  archived: false,
  publishedAt: '',
};

export default function AdminNews() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = () =>
    api('/admin/news')
      .then((data) => setItems(data.news || data.items || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      const body = { ...form };
      if (!body.publishedAt) delete body.publishedAt;
      if (form.id) await api(`/admin/news/${form.id}`, { method: 'PUT', body });
      else await api('/admin/news', { method: 'POST', body });
      toast?.push?.('Article saved');
      setForm(null);
      await load();
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  const patch = async (item, values) => {
    try {
      await api(`/admin/news/${item.id}`, { method: 'PUT', body: { ...item, ...values } });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    try {
      await api(`/admin/news/${item.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading news" />;

  return (
    <>
      <SEO title="News and notice management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">News & notices</p>
          <h1 className="display-sm">Editorial desk</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
          New article
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {items.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Published</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.title}</strong>
                    <div className="muted xsmall clamp-1">{item.excerpt}</div>
                  </td>
                  <td className="xsmall">{item.type}</td>
                  <td className="xsmall">{formatDate(item.publishedAt || item.createdAt)}</td>
                  <td>
                    <div className="tag-stack">
                      <span className={`pill ${item.published ? 'pill-live' : 'pill-draft'}`}>
                        {item.published ? 'live' : 'draft'}
                      </span>
                      {item.archived ? <span className="pill pill-draft">archived</span> : null}
                    </div>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => setForm({ ...item })}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => patch(item, { published: !item.published })}>
                        {item.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => patch(item, { archived: !item.archived })}>
                        {item.archived ? 'Restore' : 'Archive'}
                      </button>
                      <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(item)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No articles yet" description="Publish company news, notices and announcements." />
      )}

      <Modal open={Boolean(form)} title={form?.id ? 'Edit article' : 'New article'} onClose={() => setForm(null)} wide>
        {form ? (
          <div className="form-grid">
            <Field label="Title" htmlFor="n-title" full>
              <input id="n-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Type" htmlFor="n-type">
              <select id="n-type" className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="news">News</option>
                <option value="notice">Notice</option>
                <option value="announcement">Announcement</option>
              </select>
            </Field>
            <Field label="Publish date (optional)" htmlFor="n-date">
              <input id="n-date" type="date" className="input" value={(form.publishedAt || '').slice(0, 10)} onChange={(e) => setForm({ ...form, publishedAt: e.target.value })} />
            </Field>
            <Field label="Featured image URL" htmlFor="n-image" full>
              <input id="n-image" className="input" value={form.image || ''} onChange={(e) => setForm({ ...form, image: e.target.value })} />
            </Field>
            <Field label="Excerpt" htmlFor="n-excerpt" full>
              <textarea id="n-excerpt" className="input textarea" rows={2} value={form.excerpt || ''} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} />
            </Field>
            <Field label="Body" htmlFor="n-body" full>
              <textarea id="n-body" className="input textarea" rows={8} value={form.body || ''} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </Field>
            <div className="check-row">
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.published)} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
                <span>Published</span>
              </label>
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.archived)} onChange={(e) => setForm({ ...form, archived: e.target.checked })} />
                <span>Archived</span>
              </label>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
                {state.busy ? 'Saving…' : 'Save article'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
