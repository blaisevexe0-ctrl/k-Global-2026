import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { api, formatDate } from '../lib/api.js';
import { PageLoader } from '../components/UI.jsx';
import { AuditionCard } from './Home.jsx';

const Paragraphs = ({ text }) =>
  String(text || '')
    .split(/\n+/)
    .filter(Boolean)
    .map((line, index) => <p key={index}>{line}</p>);

export default function AuditionDetail() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api(`/auditions/${slug}`)
      .then((payload) => active && setData(payload))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [slug]);

  if (error) {
    return (
      <section className="section">
        <div className="shell empty-state">
          <h2>Audition not available</h2>
          <p>{error}</p>
          <Link className="btn btn-primary" to="/auditions">
            All auditions
          </Link>
        </div>
      </section>
    );
  }
  if (!data) return <PageLoader label="Loading audition" />;

  const { audition, related } = data;

  return (
    <>
      <SEO title={audition.title} description={audition.description?.slice(0, 155)} image={audition.image} />
      <section className="article-hero">
        <img src={audition.image} alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">
            {audition.category?.replace(/-/g, ' ')} · {audition.country}
          </p>
          <h1 className="display">{audition.title}</h1>
          <div className="hero-meta-inline">
            <span className={`badge badge-${audition.isOpen ? 'open' : 'closed'}`}>
              {audition.isOpen ? 'Accepting applications' : audition.phase === 'upcoming' ? 'Opens soon' : 'Closed'}
            </span>
            <span className="mono-label">
              {formatDate(audition.openingDate)} — {formatDate(audition.closingDate)}
            </span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="shell detail-grid">
          <div>
            <div className="article-body">
              <h2>About this audition</h2>
              <Paragraphs text={audition.description} />
              {audition.eligibility ? (
                <>
                  <h2>Eligibility</h2>
                  <Paragraphs text={audition.eligibility} />
                </>
              ) : null}
              {audition.requirements ? (
                <>
                  <h2>Requirements</h2>
                  <Paragraphs text={audition.requirements} />
                </>
              ) : null}
              {audition.instructions ? (
                <>
                  <h2>Application instructions</h2>
                  <Paragraphs text={audition.instructions} />
                </>
              ) : null}
            </div>
          </div>
          <aside className="detail-aside">
            <div className="panel">
              <div className="panel-head">
                <h2>Application</h2>
              </div>
              <div className="panel-body">
                <dl className="kv">
                  <div>
                    <dt>Category</dt>
                    <dd>{audition.category?.replace(/-/g, ' ')}</dd>
                  </div>
                  <div>
                    <dt>Country</dt>
                    <dd>{audition.country}</dd>
                  </div>
                  <div>
                    <dt>Opening date</dt>
                    <dd>{formatDate(audition.openingDate)}</dd>
                  </div>
                  <div>
                    <dt>Deadline</dt>
                    <dd>{formatDate(audition.closingDate)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{audition.isOpen ? `Open · ${audition.daysLeft ?? 0} days left` : 'Closed'}</dd>
                  </div>
                </dl>
                {audition.isOpen ? (
                  <Link className="btn btn-primary btn-block" to={`/apply?audition=${audition.id}`}>
                    Apply for this audition
                  </Link>
                ) : (
                  <p className="inline-note">
                    Applications for this call are closed. Browse other open auditions or read the notice page for the
                    next round.
                  </p>
                )}
                <Link className="btn btn-outline btn-block" to="/contact">
                  Ask a question
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {related?.length ? (
        <section className="section section-alt">
          <div className="shell">
            <div className="section-head">
              <h2 className="display">Related auditions</h2>
              <Link className="link-arrow" to="/auditions">
                All auditions →
              </Link>
            </div>
            <div className="grid-3">
              {related.map((item) => (
                <AuditionCard key={item.id} audition={item} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
