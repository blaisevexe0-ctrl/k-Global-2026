import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, EmptyState, Field, Modal, PageLoader, useToast } from '../../components/UI.jsx';

const BLANK = { name: '', category: 'Artist', bio: '', photo: '', published: true, sortOrder: 0 };

export default function AdminArtists() {
  const toast = useToast();
  const [artists, setArtists] = useState([]);
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = () =>
    api('/admin/artists')
      .then((data) => setArtists(data.artists || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      if (form.id) await api(`/admin/artists/${form.id}`, { method: 'PUT', body: form });
      else await api('/admin/artists', { method: 'POST', body: form });
      toast?.push?.('Artist saved');
      setForm(null);
      await load();
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  const toggle = async (artist) => {
    try {
      await api(`/admin/artists/${artist.id}`, { method: 'PUT', body: { ...artist, published: !artist.published } });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  const remove = async (artist) => {
    if (!window.confirm(`Delete ${artist.name}?`)) return;
    try {
      await api(`/admin/artists/${artist.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  if (state.loading) return <PageLoader label="Loading artists" />;

  return (
    <>
      <SEO title="Artist management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Artist management</p>
          <h1 className="display-sm">Roster profiles</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
          Add artist
        </button>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {artists.length ? (
        <div className="roster-grid">
          {artists.map((artist) => (
            <article key={artist.id} className="roster-card">
              <div className="roster-media">
                {artist.photo ? <img src={artist.photo} alt="" loading="lazy" /> : <div className="roster-placeholder" />}
              </div>
              <div className="roster-body">
                <p className="mono-label">{artist.category || 'Artist'}</p>
                <h3>{artist.name}</h3>
                <p className="muted xsmall clamp-2">{artist.bio}</p>
                <div className="row-actions">
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => setForm({ ...artist })}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => toggle(artist)}>
                    {artist.published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(artist)}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No artists yet" description="Add profile cards for the talent roster." />
      )}

      <Modal open={Boolean(form)} title={form?.id ? 'Edit artist' : 'Add artist'} onClose={() => setForm(null)}>
        {form ? (
          <div className="form-grid">
            <Field label="Name" htmlFor="ar-name">
              <input id="ar-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Category" htmlFor="ar-cat">
              <input id="ar-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </Field>
            <Field label="Photo URL" htmlFor="ar-photo" full>
              <input id="ar-photo" className="input" value={form.photo || ''} onChange={(e) => setForm({ ...form, photo: e.target.value })} />
            </Field>
            <Field label="Biography" htmlFor="ar-bio" full>
              <textarea id="ar-bio" className="input textarea" rows={4} value={form.bio || ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            </Field>
            <Field label="Display order" htmlFor="ar-order">
              <input id="ar-order" type="number" className="input" value={form.sortOrder ?? 0} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </Field>
            <div className="check-row">
              <label className="toggle">
                <input type="checkbox" checked={Boolean(form.published)} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
                <span>Published</span>
              </label>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={state.busy}>
                {state.busy ? 'Saving…' : 'Save artist'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
