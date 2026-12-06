import { useEffect, useState } from 'react';
import SEO from '../components/SEO.jsx';
import { api } from '../lib/api.js';
import { Modal, PageLoader, EmptyState } from '../components/UI.jsx';

export default function Artists() {
  const [artists, setArtists] = useState(null);
  const [active, setActive] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/artists')
      .then((data) => setArtists(data.artists))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <SEO
        title="Artists"
        description="Artists and talents represented by K-GLOBAL ENTERTAINMENT across music, performance, acting and modeling."
      />
      <section className="page-hero page-hero-short">
        <img src="/assets/artist-portrait.svg" alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">Artists</p>
          <h1 className="display">Roster</h1>
          <p className="lede">Performers and creatives developing with K-GLOBAL ENTERTAINMENT.</p>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          {error ? <p className="form-error">{error}</p> : null}
          {!artists ? (
            <PageLoader label="Loading roster" />
          ) : artists.length ? (
            <div className="grid-3 artist-grid">
              {artists.map((artist) => (
                <article key={artist.id} className="artist-card artist-card-large">
                  <button type="button" className="artist-media" onClick={() => setActive(artist)}>
                    <img src={artist.photo} alt={artist.name} loading="lazy" />
                  </button>
                  <div className="artist-body">
                    <p className="mono-label">{artist.category}</p>
                    <h3>{artist.name}</h3>
                    <p className="muted">{artist.bio?.slice(0, 110)}{artist.bio?.length > 110 ? '…' : ''}</p>
                    <button type="button" className="link-arrow" onClick={() => setActive(artist)}>
                      Profile →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Roster publishing soon"
              description="Artist profiles are managed by the company and will appear here once published."
            />
          )}
        </div>
      </section>

      <Modal open={Boolean(active)} title={active?.name || ''} onClose={() => setActive(null)} wide>
        {active ? (
          <div className="artist-profile">
            <img src={active.photo} alt={active.name} />
            <div>
              <p className="mono-label">{active.category}</p>
              <h3>{active.name}</h3>
              <p>{active.bio}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
