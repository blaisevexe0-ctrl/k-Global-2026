import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field, PageLoader, useToast } from '../../components/UI.jsx';

const BODY_FIELDS = [
  ['heading', 'Section heading'],
  ['text', 'Paragraph'],
];

export default function AdminPages() {
  const toast = useToast();
  const [pages, setPages] = useState([]);
  const [active, setActive] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  useEffect(() => {
    api('/admin/pages')
      .then((data) => {
        setPages(data.pages || []);
        setActive(data.pages?.[0]?.slug || null);
      })
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  useEffect(() => {
    const page = pages.find((p) => p.slug === active);
    if (page) {
      setDraft({
        slug: page.slug,
        title: page.title || '',
        subtitle: page.subtitle || '',
        seoTitle: page.seoTitle || '',
        seoDescription: page.seoDescription || '',
        body: Array.isArray(page.body) ? page.body.map((item) => ({ ...item })) : [],
      });
    }
  }, [active, pages]);

  const save = async () => {
    if (!draft) return;
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      await api(`/admin/pages/${draft.slug}`, {
        method: 'PUT',
        body: {
          title: draft.title,
          subtitle: draft.subtitle,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          body: draft.body,
        },
      });
      toast?.push?.(`${draft.title} saved`);
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading pages" />;

  return (
    <>
      <SEO title="Page management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Page management</p>
          <h1 className="display-sm">Edit website pages</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy || !draft}>
          {state.busy ? 'Saving…' : 'Save page'}
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <div className="tabs-row">
        {pages.map((page) => (
          <button
            key={page.slug}
            type="button"
            className={`chip ${active === page.slug ? 'is-active' : ''}`}
            onClick={() => setActive(page.slug)}
          >
            {page.slug}
          </button>
        ))}
      </div>

      {draft ? (
        <div className="panel">
          <div className="form-grid">
            <Field label="Page title" htmlFor="page-title">
              <input id="page-title" className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Subtitle" htmlFor="page-subtitle">
              <input id="page-subtitle" className="input" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="SEO title" htmlFor="page-seo-title">
              <input id="page-seo-title" className="input" value={draft.seoTitle} onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })} />
            </Field>
            <Field label="SEO description" htmlFor="page-seo-desc">
              <input id="page-seo-desc" className="input" value={draft.seoDescription} onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })} />
            </Field>
          </div>

          <h3 className="panel-subtitle">Content blocks</h3>
          {draft.body.map((block, index) => (
            <div key={index} className="block-row">
              {BODY_FIELDS.map(([key, label]) => (
                <Field key={key} label={label} htmlFor={`block-${index}-${key}`}>
                  {key === 'text' ? (
                    <textarea
                      id={`block-${index}-${key}`}
                      className="input textarea"
                      rows={3}
                      value={block[key] || ''}
                      onChange={(event) => {
                        const body = [...draft.body];
                        body[index] = { ...body[index], [key]: event.target.value };
                        setDraft({ ...draft, body });
                      }}
                    />
                  ) : (
                    <input
                      id={`block-${index}-${key}`}
                      className="input"
                      value={block[key] || ''}
                      onChange={(event) => {
                        const body = [...draft.body];
                        body[index] = { ...body[index], [key]: event.target.value };
                        setDraft({ ...draft, body });
                      }}
                    />
                  )}
                </Field>
              ))}
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => setDraft({ ...draft, body: draft.body.filter((_, i) => i !== index) })}
              >
                Remove block
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setDraft({ ...draft, body: [...draft.body, { heading: '', text: '' }] })}
          >
            Add block
          </button>
        </div>
      ) : null}
    </>
  );
}
