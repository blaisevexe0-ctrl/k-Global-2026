import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, EmptyState, Field, Modal, PageLoader, useToast } from '../../components/UI.jsx';

const BLANK = {
  title: '',
  category: 'global',
  country: 'Global',
  description: '',
  requirements: '',
  eligibility: '',
  instructions: '',
  featuredImage: '/assets/audition-stage.svg',
  status: 'draft',
  featured: false,
  applicationOpen: true,
  openingDate: new Date().toISOString().slice(0, 10),
  closingDate: '',
};

export default function AdminAuditions() {
  const toast = useToast();
  const [auditions, setAuditions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = () =>
    Promise.all([api('/admin/auditions'), api('/admin/categories')])
      .then(([list, cats]) => {
        setAuditions(list.auditions || []);
        setCategories(cats.categories || []);
      })
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    const body = { ...form };
    if (!body.closingDate) delete body.closingDate;
    try {
      if (form.id) {
        await api(`/admin/auditions/${form.id}`, { method: 'PUT', body });
      } else {
        await api('/admin/auditions', { method: 'POST', body });
      }
      toast?.push?.(form.id ? 'Audition updated' : 'Audition created');
      setForm(null);
      await load();
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  const toggle = async (audition, patch) => {
    try {
      await api(`/admin/auditions/${audition.id}`, { method: 'PUT', body: { ...audition, ...patch } });
      await load();
      toast?.push?.('Audition updated');
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  const remove = async (audition) => {
    try {
      await api(`/admin/auditions/${audition.id}`, { method: 'DELETE' });
      toast?.push?.('Audition deleted');
      await load();
    } catch (err) {
      if (err.status === 409 || /application/i.test(err.message)) {
        if (window.confirm(`${err.message}\n\nDelete anyway?`)) {
          try {
            await api(`/admin/auditions/${audition.id}?force=true`, { method: 'DELETE' });
            await load();
          } catch (inner) {
            setState((prev) => ({ ...prev, error: inner.message }));
          }
          return;
        }
      }
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading auditions" />;

  return (
    <>
      <SEO title="Audition management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Audition management</p>
          <h1 className="display-sm">Rounds & categories</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
          New audition
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {auditions.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Country</th>
                <th>Window</th>
                <th>Applications</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {auditions.map((audition) => (
                <tr key={audition.id}>
                  <td>
                    <strong>{audition.title}</strong>
                    <div className="muted xsmall">/auditions/{audition.slug}</div>
                  </td>
                  <td className="xsmall">{audition.category}</td>
                  <td className="xsmall">{audition.country}</td>
                  <td className="xsmall">
                    {audition.openingDate || '—'} → {audition.closingDate || 'open'}
                  </td>
                  <td className="xsmall">{audition.applications}</td>
                  <td>
                    <div className="tag-stack">
                      <span className={`pill ${audition.status === 'published' ? 'pill-live' : 'pill-draft'}`}>
                        {audition.status}
                      </span>
                      {audition.featured ? <span className="pill pill-featured">featured</span> : null}
                      <span className={`pill ${audition.applicationOpen ? 'pill-live' : 'pill-draft'}`}>
                        {audition.applicationOpen ? 'applications on' : 'applications off'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => setForm({ ...audition })}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={() =>
                          toggle(audition, { status: audition.status === 'published' ? 'draft' : 'published' })
                        }
                      >
                        {audition.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <Link className="btn btn-xs btn-ghost" to={`/auditions/${audition.slug}`}>
                        View
                      </Link>
                      <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(audition)}>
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
        <EmptyState title="No auditions yet" description="Create your first audition round to start accepting applications." />
      )}

      <div className="panel">
        <h2 className="panel-title">Categories</h2>
        <div className="tag-stack">
          {categories.map((category) => (
            <span key={category.slug} className="pill pill-draft">
              {category.name}
            </span>
          ))}
        </div>
      </div>

      <Modal open={Boolean(form)} title={form?.id ? 'Edit audition' : 'New audition'} onClose={() => setForm(null)} wide>
        {form ? (
          <div className="form-grid">
            <Field label="Title" htmlFor="a-title" full>
              <input id="a-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Category" htmlFor="a-category">
              <select id="a-category" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Country" htmlFor="a-country">
              <input id="a-country" className="input" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
            </Field>
            <Field label="Opening date" htmlFor="a-open">
              <input id="a-open" type="date" className="input" value={form.openingDate || ''} onChange={(e) => setForm({ ...form, openingDate: e.target.value })} />
            </Field>
            <Field label="Closing date" htmlFor="a-close">
              <input id="a-close" type="date" className="input" value={form.closingDate || ''} onChange={(e) => setForm({ ...form, closingDate: e.target.value })} />
            </Field>
            <Field label="Featured image URL" htmlFor="a-image" full>
              <input id="a-image" className="input" value={form.featuredImage || ''} onChange={(e) => setForm({ ...form, featuredImage: e.target.value })} />
            </Field>
            <Field label="Description" htmlFor="a-desc" full>
              <textarea id="a-desc" className="input textarea" rows={4} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label="Requirements" htmlFor="a-req" full>
              <textarea id="a-req" className="input textarea" rows={3} value={form.requirements || ''} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />
            </Field>
            <Field label="Eligibility" htmlFor="a-elig" full>
              <textarea id="a-elig" className="input textarea" rows={3} value={form.eligibility || ''} onChange={(e) => setForm({ ...form, eligibility: e.target.value })} />
            </Field>
            <Field label="Application instructions" htmlFor="a-instr" full>
              <textarea id="a-instr" className="input textarea" rows={3} value={form.instructions || ''} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
            </Field>
            <Field label="Status" htmlFor="a-status">
              <select id="a-status" className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </Field>
            <div className="check-row">
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.featured)} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
                <span>Featured</span>
              </label>
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.applicationOpen)} onChange={(e) => setForm({ ...form, applicationOpen: e.target.checked })} />
                <span>Applications open</span>
              </label>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
                {state.busy ? 'Saving…' : 'Save audition'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
