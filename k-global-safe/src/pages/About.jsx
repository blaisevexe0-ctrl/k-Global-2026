import { useEffect, useState } from 'react';
import SEO from '../components/SEO.jsx';
import { api } from '../lib/api.js';
import { PageLoader } from '../components/UI.jsx';

const PILLARS = [
  { title: 'Company Overview', key: 'overview' },
  { title: 'Our Vision', key: 'vision' },
  { title: 'Our Mission', key: 'mission' },
  { title: 'Our Philosophy', key: 'philosophy' },
  { title: 'Global Entertainment', key: 'global' },
  { title: 'Talent Discovery', key: 'discovery' },
  { title: 'Artist Development', key: 'development' },
];

export default function About() {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/pages/about')
      .then((data) => setPage(data.page))
      .catch((err) => setError(err.message));
  }, []);

  if (!page && !error) return <PageLoader label="Loading company profile" />;

  const blocks = Array.isArray(page?.body) ? page.body : [];
  const byKey = Object.fromEntries(blocks.map((block) => [block.key, block]));

  return (
    <>
      <SEO title={page?.seoTitle || 'About us'} description={page?.seoDescription || page?.subtitle} />
      <section className="page-hero">
        <img src="/assets/about-editorial.svg" alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">K-GLOBAL ENTERTAINMENT</p>
          <h1 className="display">{page?.title || 'About us'}</h1>
          <p className="lede">{page?.subtitle}</p>
        </div>
      </section>

      <section className="section">
        <div className="shell split">
          <div className="split-copy">
            <p className="eyebrow">Who we are</p>
            <h2 className="display">{byKey.overview?.heading || 'A global entertainment company'}</h2>
            <p className="lede">{byKey.overview?.body}</p>
            {error ? <p className="form-error">{error}</p> : null}
          </div>
          <div className="split-media">
            <img src="/assets/studio-editorial.svg" alt="K-GLOBAL creative studio" loading="lazy" />
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="shell">
          <div className="section-head">
            <div>
              <p className="eyebrow">What guides us</p>
              <h2 className="display">Vision, mission and philosophy</h2>
            </div>
          </div>
          <div className="grid-3">
            {['vision', 'mission', 'philosophy'].map((key) => (
              <article key={key} className="panel">
                <div className="panel-body">
                  <p className="mono-label">{byKey[key]?.heading || key}</p>
                  <p>{byKey[key]?.body || 'Content is managed by the company administrator.'}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="section-head">
            <div>
              <p className="eyebrow">How we work</p>
              <h2 className="display">From discovery to development</h2>
            </div>
          </div>
          <div className="editorial-rows">
            {['global', 'discovery', 'development'].map((key, index) => (
              <article key={key} className="editorial-row">
                <span className="mono-label">0{index + 1}</span>
                <div>
                  <h3>{byKey[key]?.heading || PILLARS.find((p) => p.key === key)?.title}</h3>
                  <p>{byKey[key]?.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-ink">
        <div className="shell">
          <p className="eyebrow">Company principles</p>
          <h2 className="display">Professional standards across every market</h2>
          <div className="grid-4 principle-grid">
            {[
              ['Transparency', 'Every applicant receives a clear process, timeline and outcome.'],
              ['Craft', 'Vocal, performance and creative training led by working professionals.'],
              ['Respect', 'Applicant media is private, reviewed confidentially and never resold.'],
              ['Longevity', 'We invest in sustainable careers, not single moments.'],
            ].map(([title, body]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
