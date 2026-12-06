import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field, PageLoader, useToast } from '../../components/UI.jsx';

export default function AdminSettings() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  useEffect(() => {
    api('/admin/settings')
      .then((data) => setSettings(data.settings || {}))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));
  }, []);

  const set = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));
  const setNested = (group, key, value) =>
    setSettings((prev) => ({ ...prev, [group]: { ...(prev?.[group] || {}), [key]: value } }));

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      const data = await api('/admin/settings', {
        method: 'PUT',
        body: {
          siteName: settings.siteName,
          companyName: settings.companyName,
          logoText: settings.logoText,
          logoImage: settings.logoImage,
          favicon: settings.favicon,
          contactEmail: settings.contactEmail,
          contactPhone: settings.contactPhone,
          address: settings.address,
          footerNote: settings.footerNote,
          social: settings.social || {},
          seo: settings.seo || {},
          maintenance: settings.maintenance || { enabled: false, message: '' },
        },
      });
      setSettings(data.settings);
      toast?.push?.('Website settings saved');
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading settings" />;
  if (!settings) return <Alert tone="error">{state.error || 'Settings unavailable.'}</Alert>;

  const social = settings.social || {};
  const seo = settings.seo || {};
  const maintenance = settings.maintenance || { enabled: false, message: '' };

  return (
    <>
      <SEO title="Website settings" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Website settings</p>
          <h1 className="display-sm">Brand, contact & SEO</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
          {state.busy ? 'Saving…' : 'Save settings'}
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <div className="panel">
        <h2 className="panel-title">Identity</h2>
        <div className="form-grid">
          <Field label="Website name" htmlFor="s-site">
            <input id="s-site" className="input" value={settings.siteName || ''} onChange={(e) => set('siteName', e.target.value)} />
          </Field>
          <Field label="Company name" htmlFor="s-company">
            <input id="s-company" className="input" value={settings.companyName || ''} onChange={(e) => set('companyName', e.target.value)} />
          </Field>
          <Field label="Logo text" htmlFor="s-logo-text">
            <input id="s-logo-text" className="input" value={settings.logoText || ''} onChange={(e) => set('logoText', e.target.value)} />
          </Field>
          <Field label="Logo image URL" htmlFor="s-logo-image">
            <input id="s-logo-image" className="input" value={settings.logoImage || ''} onChange={(e) => set('logoImage', e.target.value)} />
          </Field>
          <Field label="Favicon URL" htmlFor="s-favicon">
            <input id="s-favicon" className="input" value={settings.favicon || ''} onChange={(e) => set('favicon', e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Contact</h2>
        <div className="form-grid">
          <Field label="Contact email" htmlFor="s-email">
            <input id="s-email" className="input" value={settings.contactEmail || ''} onChange={(e) => set('contactEmail', e.target.value)} />
          </Field>
          <Field label="Contact phone" htmlFor="s-phone">
            <input id="s-phone" className="input" value={settings.contactPhone || ''} onChange={(e) => set('contactPhone', e.target.value)} />
          </Field>
          <Field label="Address" htmlFor="s-address" full>
            <input id="s-address" className="input" value={settings.address || ''} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <Field label="Footer note" htmlFor="s-footer" full>
            <textarea id="s-footer" className="input textarea" rows={2} value={settings.footerNote || ''} onChange={(e) => set('footerNote', e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Social links</h2>
        <div className="form-grid">
          {['instagram', 'youtube', 'x', 'tiktok', 'facebook'].map((key) => (
            <Field key={key} label={key.toUpperCase()} htmlFor={`s-social-${key}`}>
              <input
                id={`s-social-${key}`}
                className="input"
                value={social[key] || ''}
                onChange={(e) => setNested('social', key, e.target.value)}
                placeholder="https://"
              />
            </Field>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">SEO</h2>
        <div className="form-grid">
          <Field label="Default title" htmlFor="s-seo-title">
            <input id="s-seo-title" className="input" value={seo.title || ''} onChange={(e) => setNested('seo', 'title', e.target.value)} />
          </Field>
          <Field label="Default description" htmlFor="s-seo-desc">
            <textarea id="s-seo-desc" className="input textarea" rows={2} value={seo.description || ''} onChange={(e) => setNested('seo', 'description', e.target.value)} />
          </Field>
          <Field label="Keywords" htmlFor="s-seo-keywords">
            <input id="s-seo-keywords" className="input" value={seo.keywords || ''} onChange={(e) => setNested('seo', 'keywords', e.target.value)} />
          </Field>
          <Field label="Social share image URL" htmlFor="s-seo-image">
            <input id="s-seo-image" className="input" value={seo.ogImage || ''} onChange={(e) => setNested('seo', 'ogImage', e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="panel">
        <h2 className="panel-title">Maintenance</h2>
        <label className="toggle">
          <input
            type="checkbox"
            checked={Boolean(maintenance.enabled)}
            onChange={(e) => setNested('maintenance', 'enabled', e.target.checked)}
          />
          <span>Enable maintenance notice</span>
        </label>
        <Field label="Maintenance message" htmlFor="s-maintenance">
          <textarea
            id="s-maintenance"
            className="input textarea"
            rows={2}
            value={maintenance.message || ''}
            onChange={(e) => setNested('maintenance', 'message', e.target.value)}
          />
        </Field>
      </div>

      <div className="panel">
        <h2 className="panel-title">Announcements</h2>
        <BroadcastForm onDone={() => toast?.push?.('Announcement published')} />
      </div>
    </>
  );
}

function BroadcastForm({ onDone }) {
  const [form, setForm] = useState({ title: '', body: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/admin/notifications', { method: 'POST', body: { ...form, broadcast: true } });
      setForm({ title: '', body: '' });
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-grid" onSubmit={submit}>
      <Alert tone="error">{error}</Alert>
      <Field label="Title" htmlFor="b-title" full>
        <input id="b-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      </Field>
      <Field label="Message" htmlFor="b-body" full>
        <textarea id="b-body" className="input textarea" rows={2} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Publishing…' : 'Publish announcement'}
      </button>
    </form>
  );
}
