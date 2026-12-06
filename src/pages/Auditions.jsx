import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { AuditionCard } from './Home.jsx';
import { api } from '../lib/api.js';
import { PageLoader, EmptyState } from '../components/UI.jsx';

export default function Auditions() {
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ auditions: [], filters: { categories: [], countries: [] } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(params.get('q') || '');

  const query = useMemo(
    () => ({
      category: params.get('category') || 'all',
      country: params.get('country') || 'all',
      status: params.get('status') || 'all',
      q: params.get('q') || '',
    }),
    [params],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    const search$ = new URLSearchParams();
    if (query.category !== 'all') search$.set('category', query.category);
    if (query.country !== 'all') search$.set('country', query.country);
    if (query.status !== 'all') search$.set('status', query.status);
    if (query.q) search$.set('q', query.q);
    api(`/auditions?${search$.toString()}`)
      .then((data) => {
        if (active) {
          setState(data);
          setError('');
        }
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <>
      <SEO
        title="Auditions"
        description="Open K-GLOBAL auditions for vocal, rap, dance, acting and modeling talent worldwide."
      />
      <section className="page-hero page-hero-short">
        <img src="/assets/audition-stage.svg" alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">Audition</p>
          <h1 className="display">Open calls</h1>
          <p className="lede">
            Global, online and special auditions across vocal, rap, dance, acting and modeling. Read the requirements,
            then submit your application.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="shell">
          <div className="toolbar">
            <div className="search-field">
              <label className="sr-only" htmlFor="audition-search">
                Search auditions
              </label>
              <input
                id="audition-search"
                className="input"
                placeholder="Search auditions"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && update('q', search)}
              />
            </div>
            <select className="select" value={query.category} onChange={(e) => update('category', e.target.value)} aria-label="Category">
              <option value="all">All categories</option>
              {state.filters.categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
            <select className="select" value={query.country} onChange={(e) => update('country', e.target.value)} aria-label="Country">
              <option value="all">All countries</option>
              {state.filters.countries.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
            <select className="select" value={query.status} onChange={(e) => update('status', e.target.value)} aria-label="Status">
              <option value="all">All statuses</option>
              <option value="open">Open now</option>
              <option value="closed">Closed</option>
            </select>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => update('q', search)}>
              Search
            </button>
          </div>

          {error ? <p className="form-error">{error}</p> : null}
          {loading ? (
            <PageLoader label="Loading auditions" />
          ) : state.auditions.length ? (
            <div className="grid-3 audition-grid">
              {state.auditions.map((audition) => (
                <AuditionCard key={audition.id} audition={audition} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No auditions match these filters"
              description="Try another category or country, or browse every open call."
              action={
                <Link className="btn btn-primary" to="/auditions">
                  Reset filters
                </Link>
              }
            />
          )}
        </div>
      </section>
    </>
  );
}
