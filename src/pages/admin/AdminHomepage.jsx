import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { useToast } from '../../components/UI.jsx';
import { Alert, Field, PageLoader } from '../../components/UI.jsx';

const HERO_FIELDS = [
  ['eyebrow', 'Eyebrow label'],
  ['headline', 'Headline'],
  ['description', 'Supporting line'],
  ['primaryCta', 'Primary button label'],
  ['secondaryCta', 'Secondary button label'],
  ['mediaUrl', 'Banner image URL'],
  ['videoUrl', 'Banner video URL (optional)'],
];

export default function AdminHomepage() {
  const toast = useToast();
  const [hero, setHero] = useState(null);
  const [sections, setSections] = useState([]);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  useEffect(() => {
    api('/admin/homepage')
      .then((data) => {
        setHero(data.hero || {});
        setSections(data.sections || []);
      })
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      await api('/admin/homepage', { method: 'PUT', body: { hero, sections } });
      toast?.push?.('Homepage saved');
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  const updateSection = (key, patch) =>
    setSections((prev) => prev.map((section) => (section.key === key ? { ...section, ...patch } : section)));

  const move = (index, direction) => {
    const next = [...sections];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSections(next.map((section, i) => ({ ...section, order: i + 1 })));
  };

  if (state.loading) return <PageLoader label="Loading homepage settings" />;

  return (
    <>
      <SEO title="Homepage management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Homepage management</p>
          <h1 className="display-sm">Hero & sections</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
          {state.busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <div className="panel">
        <h2 className="panel-title">Hero</h2>
        <div className="form-grid">
          {HERO_FIELDS.map(([key, label]) => (
            <Field key={key} label={label} htmlFor={`hero-${key}`}>
              <input
                id={`hero-${key}`}
                className="input"
                value={hero?.[key] || ''}
                onChange={(event) => setHero({ ...hero, [key]: event.target.value })}
              />
            </Field>
          ))}
          <Field label="Banner media type" htmlFor="hero-mediaType">
            <select
              id="hero-mediaType"
              className="input"
              value={hero?.mediaType || 'image'}
              onChange={(event) => setHero({ ...hero, mediaType: event.target.value })}
            >
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
          </Field>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Sections</h2>
        <p className="muted xsmall">Reorder, rename or hide homepage sections. Changes apply immediately after saving.</p>
        <ul className="section-list">
          {sections.map((section, index) => (
            <li key={section.key} className="section-row">
              <div className="section-row-main">
                <span className="mono-label">{section.key}</span>
                <input
                  className="input"
                  value={section.title || ''}
                  onChange={(event) => updateSection(section.key, { title: event.target.value })}
                />
              </div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={section.visible}
                  onChange={(event) => updateSection(section.key, { visible: event.target.checked })}
                />
                <span>Visible</span>
              </label>
              <div className="section-row-actions">
                <button type="button" className="btn btn-xs btn-ghost" onClick={() => move(index, -1)} disabled={index === 0}>
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => move(index, 1)}
                  disabled={index === sections.length - 1}
                >
                  ↓
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
