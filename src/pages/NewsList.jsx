import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { api, formatDate } from '../lib/api.js';
import { PageLoader, EmptyState } from '../components/UI.jsx';

export default function NewsList({ type = 'news' }) {
  const [params, setParams] = useSearchParams();
  const [articles, setArticles] = useState(null);
  const [error, setError] = useState('');
  const search = params.get('q') || '';
  const isNotice = type === 'notice';

  useEffect(() => {
    let active = true;
    setArticles(null);
    const query = new URLSearchParams({ type });
    if (search) query.set('q', search);
    api(`/news?${query.toString()}`)
      .then((data) => active && setArticles(data.articles))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [type, search]);

  const featured = articles?.[0];
  const rest = articles?.slice(1) || [];

  return (
    <>
      <SEO
        title={isNotice ? 'Notice' : 'News'}
        description={
          isNotice
            ? 'Official K-GLOBAL ENTERTAINMENT announcements and audition notices.'
            : 'News, editorial features and company updates from K-GLOBAL ENTERTAINMENT.'
        }
      />
      <section className="page-hero page-hero-short">
        <img src={isNotice ? '/assets/notice-editorial.svg' : '/assets/news-editorial.svg'} alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">{isNotice ? 'Notice' : 'Newsroom'}</p>
          <h1 className="display">{isNotice ? 'Announcements' : 'News'}</h1>
          <p className="lede">
            {isNotice
              ? 'Official company notices, audition schedules and platform updates.'
              : 'Editorial coverage of auditions, artist development and the global business of entertainment.'}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <form
            className="toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              const next = new URLSearchParams(params);
              const value = new FormData(event.currentTarget).get('q');
              if (value) next.set('q', String(value));
              else next.delete('q');
              setParams(next, { replace: true });
            }}
          >
            <div className="search-field">
              <label className="sr-only" htmlFor="news-search">
                Search
              </label>
              <input
                id="news-search"
                name="q"
                className="input"
                placeholder={isNotice ? 'Search announcements' : 'Search articles'}
                defaultValue={search}
              />
            </div>
            <button type="submit" className="btn btn-ghost btn-sm">
              Search
            </button>
          </form>

          {error ? <p className="form-error">{error}</p> : null}
          {!articles ? (
            <PageLoader label={isNotice ? 'Loading notices' : 'Loading news'} />
          ) : articles.length ? (
            <>
              {featured ? (
                <article className="featured-article">
                  <Link to={`/${isNotice ? 'notice' : 'news'}/${featured.slug}`} className="featured-article-media">
                    <img src={featured.image} alt="" />
                  </Link>
                  <div className="featured-article-copy">
                    <p className="mono-label">
                      Featured · {formatDate(featured.publishedAt)}
                    </p>
                    <h2>
                      <Link to={`/${isNotice ? 'notice' : 'news'}/${featured.slug}`}>{featured.title}</Link>
                    </h2>
                    <p className="lede">{featured.excerpt}</p>
                    <Link className="link-arrow" to={`/${isNotice ? 'notice' : 'news'}/${featured.slug}`}>
                      Read more →
                    </Link>
                  </div>
                </article>
              ) : null}

              {rest.length ? (
                <div className="grid-3 article-grid">
                  {rest.map((article) => (
                    <article key={article.id} className="article-card">
                      <Link to={`/${isNotice ? 'notice' : 'news'}/${article.slug}`} className="article-card-media">
                        <img src={article.image} alt="" loading="lazy" />
                      </Link>
                      <p className="mono-label">{formatDate(article.publishedAt)}</p>
                      <h3>
                        <Link to={`/${isNotice ? 'notice' : 'news'}/${article.slug}`}>{article.title}</Link>
                      </h3>
                      <p className="muted">{article.excerpt}</p>
                    </article>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <EmptyState
              title={search ? 'No matching articles' : 'Nothing published yet'}
              description={search ? 'Try a different search term.' : 'New content will appear here once published.'}
            />
          )}
        </div>
      </section>
    </>
  );
}
