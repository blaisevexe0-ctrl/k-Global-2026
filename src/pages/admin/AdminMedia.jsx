import { useEffect, useRef, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api, formatBytes, formatDate } from '../../lib/api.js';
import { Alert, EmptyState, PageLoader, useToast } from '../../components/UI.jsx';

export default function AdminMedia() {
  const toast = useToast();
  const inputRef = useRef(null);
  const [assets, setAssets] = useState([]);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = () =>
    api('/admin/media')
      .then((data) => setAssets(data.media || data.assets || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      await api('/admin/media', { method: 'POST', body });
      toast?.push?.('Asset uploaded');
      await load();
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async (asset) => {
    if (!window.confirm('Delete this asset? Pages using it will show the fallback image.')) return;
    try {
      await api(`/admin/media/${asset.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setState((prev) => ({ ...prev, error: err.message }));
    }
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast?.push?.('URL copied');
    } catch {
      setState((prev) => ({ ...prev, error: 'Copy failed — select the URL manually.' }));
    }
  };

  return (
    <>
      <SEO title="Media library" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Media management</p>
          <h1 className="display-sm">Website assets</h1>
          <p className="muted small">Upload images and videos, then paste the URL into any content field.</p>
        </div>
        <label className="btn btn-primary">
          {state.busy ? 'Uploading…' : 'Upload asset'}
          <input ref={inputRef} type="file" hidden onChange={upload} accept="image/*,video/*" />
        </label>
      </div>
      <Alert tone="error">{state.error}</Alert>

      {state.loading ? (
        <PageLoader label="Loading media" />
      ) : assets.length ? (
        <div className="media-grid">
          {assets.map((asset) => (
            <figure key={asset.id} className="media-card">
              {String(asset.mimeType || '').startsWith('video') ? (
                <video src={asset.url} controls preload="metadata" />
              ) : (
                <img src={asset.url} alt="" loading="lazy" />
              )}
              <figcaption>
                <span className="mono-label clamp-1">{asset.name}</span>
                <span className="muted xsmall">
                  {formatBytes(asset.sizeBytes)} · {formatDate(asset.createdAt)}
                </span>
                <div className="row-actions">
                  <button type="button" className="btn btn-xs btn-ghost" onClick={() => copy(asset.url)}>
                    Copy URL
                  </button>
                  <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(asset)}>
                    Delete
                  </button>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <EmptyState title="No assets yet" description="Upload hero banners, audition imagery or artist photos." />
      )}
    </>
  );
}
