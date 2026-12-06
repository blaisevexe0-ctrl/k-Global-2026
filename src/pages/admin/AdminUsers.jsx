import { useEffect, useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api, formatDate } from '../../lib/api.js';
import { Alert, EmptyState, Field, PageLoader, useToast } from '../../components/UI.jsx';

export default function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [state, setState] = useState({ loading: true, busy: false, error: '' });

  const load = (search = '') =>
    api(`/admin/users${search ? `?q=${encodeURIComponent(search)}` : ''}`)
      .then((data) => setUsers(data.users || []))
      .catch((err) => setState((prev) => ({ ...prev, error: err.message })))
      .finally(() => setState((prev) => ({ ...prev, loading: false })));

  useEffect(() => {
    load();
  }, []);

  const patch = async (user, values) => {
    setState((prev) => ({ ...prev, busy: true, error: '' }));
    try {
      await api(`/admin/users/${user.id}`, { method: 'PATCH', body: values });
      toast?.push?.('Account updated');
      setEditing(null);
      await load(query);
      setState((prev) => ({ ...prev, busy: false }));
    } catch (err) {
      setState((prev) => ({ ...prev, busy: false, error: err.message }));
    }
  };

  return (
    <>
      <SEO title="User management" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">User management</p>
          <h1 className="display-sm">Accounts & roles</h1>
          <p className="muted small">Only the authorised administrator can hold the admin role.</p>
        </div>
      </div>
      <Alert tone="error">{state.error}</Alert>

      <form
        className="toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          load(query);
        }}
      >
        <input
          className="input"
          placeholder="Search name or email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search users"
        />
        <button type="submit" className="btn btn-ghost">
          Search
        </button>
      </form>

      {state.loading ? (
        <PageLoader label="Loading accounts" />
      ) : users.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Roles</th>
                <th>Status</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <strong>{user.fullName || '—'}</strong>
                    <div className="muted xsmall">{user.stageName}</div>
                  </td>
                  <td className="xsmall">{user.email}</td>
                  <td className="xsmall">{(user.roles || []).join(', ') || 'applicant'}</td>
                  <td className="xsmall">{user.status || 'active'}</td>
                  <td className="xsmall">{formatDate(user.createdAt)}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn btn-xs btn-ghost" onClick={() => setEditing({ ...user })}>
                        Manage
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost"
                        onClick={() => patch(user, { status: user.status === 'suspended' ? 'active' : 'suspended' })}
                      >
                        {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No accounts found" description="Registered applicants will appear here." />
      )}

      {editing ? (
        <div className="panel">
          <h2 className="panel-title">Manage {editing.email}</h2>
          <div className="form-grid">
            <Field label="Full name" htmlFor="u-name">
              <input
                id="u-name"
                className="input"
                value={editing.fullName || ''}
                onChange={(event) => setEditing({ ...editing, fullName: event.target.value })}
              />
            </Field>
            <Field label="Account status" htmlFor="u-status">
              <select
                id="u-status"
                className="input"
                value={editing.status || 'active'}
                onChange={(event) => setEditing({ ...editing, status: event.target.value })}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </select>
            </Field>
            <Field label="Role" htmlFor="u-role">
              <select
                id="u-role"
                className="input"
                value={(editing.roles || ['applicant'])[0]}
                onChange={(event) => setEditing({ ...editing, roles: [event.target.value] })}
              >
                <option value="applicant">Applicant</option>
                <option value="admin">Administrator</option>
              </select>
            </Field>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={state.busy}
              onClick={() =>
                patch(editing, {
                  fullName: editing.fullName,
                  status: editing.status,
                  role: (editing.roles || ['applicant'])[0],
                })
              }
            >
              {state.busy ? 'Saving…' : 'Save account'}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
