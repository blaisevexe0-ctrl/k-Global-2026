import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api, formatDate, statusLabel } from '../../lib/api.js';
import { Alert, EmptyState, PageLoader, StatusBadge } from '../../components/UI.jsx';

const STATUSES = ['all', 'submitted', 'under_review', 'shortlisted', 'final_evaluation', 'passed', 'not_selected'];

export default function AdminApplications() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [state, setState] = useState({ loading: true, error: '' });
  const status = params.get('status') || 'all';
  const query = params.get('q') || '';

  useEffect(() => {
    const search = new URLSearchParams();
    if (status !== 'all') search.set('status', status);
    if (query) search.set('q', query);
    api(`/admin/applications?${search.toString()}`)
      .then((data) => setRows(data.applications || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));
  }, [status, query]);

  const counts = useMemo(() => {
    const map = { all: rows.length };
    rows.forEach((row) => {
      map[row.status] = (map[row.status] || 0) + 1;
    });
    return map;
  }, [rows]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <SEO title="Application management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Application management</p>
          <h1 className="display-sm">Review applicants</h1>
        </div>
        <a className="btn btn-ghost" href="/api/admin/applications/export.csv">
          Export CSV
        </a>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search name, email or audition"
          value={query}
          onChange={(event) => setParam('q', event.target.value)}
          aria-label="Search applications"
        />
        <div className="tabs-row">
          {STATUSES.map((value) => (
            <button
              key={value}
              type="button"
              className={`chip ${status === value ? 'is-active' : ''}`}
              onClick={() => setParam('status', value === 'all' ? '' : value)}
            >
              {value === 'all' ? 'All' : statusLabel(value)}
              {counts[value] ? <span className="chip-count">{counts[value]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {state.loading ? (
        <PageLoader label="Loading applications" />
      ) : rows.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Audition</th>
                <th>Category</th>
                <th>Country</th>
                <th>Submitted</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.name}</strong>
                    <div className="muted xsmall">{row.email}</div>
                  </td>
                  <td className="xsmall">{row.audition}</td>
                  <td className="xsmall">{row.category || row.preferredCategory || '—'}</td>
                  <td className="xsmall">{row.country || '—'}</td>
                  <td className="xsmall">{formatDate(row.submittedAt)}</td>
                  <td>
                    <StatusBadge status={row.status}>{statusLabel(row.status)}</StatusBadge>
                  </td>
                  <td>
                    <Link className="btn btn-xs btn-ghost" to={`/admin/applications/${row.id}`}>
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No applications match" description="Adjust the filters or wait for new submissions." />
      )}
    </>
  );
}
