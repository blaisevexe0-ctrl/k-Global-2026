import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { api, formatDate } from '../lib/api.js';
import { PageLoader } from '../components/UI.jsx';

export default function NewsDetail({ type = 'news' }) {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const base = type === 'notice' ? 'notice' : 'news';

  useEffect(() => {
    let active = true;
    setData(null);
    api(`/news/${slug}`)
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
          <h2>Article not available</h2>
          <p>{error}</p>
          <Link className="btn btn-primary" to={`/${base}`}>
            Back to {base}
          </Link>
        </div>
      </section>
    );
  }
  if (!data) return <PageLoader label="Loading article" />;

  const { article, related } = data;

  return (
    <>
      <SEO title={article.title} description={article.excerpt} image={article.image} type="article" />
      <article>
        <header className="article-hero article-hero-tall">
          <img src={article.image} alt="" />
          <div className="page-hero-veil" />
          <div className="shell page-hero-copy">
            <p className="eyebrow">
              {article.type === 'notice' ? 'Notice' : 'News'} · {formatDate(article.publishedAt)}
            </p>
            <h1 className="display">{article.title}</h1>
            {article.excerpt ? <p className="lede">{article.excerpt}</p> : null}
          </div>
        </header>
        <div className="shell article-body">
          {String(article.body || '')
            .split(/\n+/)
            .filter(Boolean)
            .map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          <div className="article-foot">
            <Link className="link-arrow" to={`/${base}`}>
              ← All {base === 'notice' ? 'notices' : 'articles'}
            </Link>
            <span className="mono-label">Published {formatDate(article.publishedAt)}</span>
          </div>
        </div>
      </article>

      {related?.length ? (
        <section className="section section-alt">
          <div className="shell">
            <div className="section-head">
              <h2 className="display">More from {base === 'notice' ? 'notice' : 'the newsroom'}</h2>
            </div>
            <div className="grid-3 article-grid">
              {related.map((item) => (
                <article key={item.id} className="article-card">
                  <Link to={`/${base}/${item.slug}`} className="article-card-media">
                    <img src={item.image} alt="" loading="lazy" />
                  </Link>
                  <p className="mono-label">{formatDate(item.publishedAt)}</p>
                  <h3>
                    <Link to={`/${base}/${item.slug}`}>{item.title}</Link>
                  </h3>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
