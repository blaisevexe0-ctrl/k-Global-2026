import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, EmptyState, Field, PageLoader, useToast } from '../../components/UI.jsx';

const BLANK = { question: '', answer: '', published: true, sortOrder: 0 };

export default function AdminFaqs() {
  const toast = useToast();
  const [faqs, setFaqs] = useState([]);
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = () =>
    api('/admin/faqs')
      .then((data) => setFaqs(data.faqs || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      if (form.id) await api(`/admin/faqs/${form.id}`, { method: 'PUT', body: form });
      else await api('/admin/faqs', { method: 'POST', body: form });
      toast?.push?.('FAQ saved');
      setForm(null);
      await load();
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  const remove = async (faq) => {
    if (!window.confirm('Delete this FAQ?')) return;
    try {
      await api(`/admin/faqs/${faq.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  return (
    <>
      <SEO title="FAQ management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">FAQ management</p>
          <h1 className="display-sm">Applicant guidance</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
          Add FAQ
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {state.loading ? (
        <PageLoader label="Loading FAQs" />
      ) : faqs.length ? (
        <div className="record-stack">
          {faqs.map((faq) => (
            <article key={faq.id} className="panel">
              <div className="panel-head">
                <h2 className="panel-title">{faq.question}</h2>
                <span className={`pill ${faq.published ? 'pill-live' : 'pill-draft'}`}>
                  {faq.published ? 'published' : 'draft'}
                </span>
              </div>
              <p className="muted small pre-line">{faq.answer}</p>
              <div className="row-actions">
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => setForm({ ...faq })}>
                  Edit
                </button>
                <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(faq)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No FAQs yet" description="Answer common questions about eligibility, media and statuses." />
      )}

      {form ? (
        <div className="panel">
          <h2 className="panel-title">{form.id ? 'Edit FAQ' : 'New FAQ'}</h2>
          <div className="form-grid">
            <Field label="Question" htmlFor="faq-q" full>
              <input id="faq-q" className="input" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />
            </Field>
            <Field label="Answer" htmlFor="faq-a" full>
              <textarea id="faq-a" className="input textarea" rows={4} value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
            </Field>
            <Field label="Display order" htmlFor="faq-order">
              <input id="faq-order" type="number" className="input" value={form.sortOrder ?? 0} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </Field>
            <div className="check-row">
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.published)} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
                <span>Published</span>
              </label>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
              {state.busy ? 'Saving…' : 'Save FAQ'}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
