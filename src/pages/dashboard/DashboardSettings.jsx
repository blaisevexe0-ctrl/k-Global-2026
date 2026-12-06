import { useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, Field } from '../../components/UI.jsx';

export default function DashboardSettings() {
  const { user } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [state, setState] = useState({ busy: false, error: '', message: '' });

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: '', message: '' });
    if (form.newPassword !== form.confirm) {
      setState({ busy: false, error: 'The new passwords do not match.', message: '' });
      return;
    }
    try {
      await api('/applicant/password', {
        method: 'POST',
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setState({ busy: false, error: '', message: 'Password updated.' });
    } catch (err) {
      setState({ busy: false, error: err.message, message: '' });
    }
  };

  return (
    <>
      <SEO title="Account settings" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Account settings</p>
          <h1 className="display-sm">Security & account</h1>
        </div>
      </div>

      <div className="detail-grid">
        <div className="panel">
          <h2 className="panel-title">Account</h2>
          <dl className="review-list">
            <div>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div>
              <dt>Email status</dt>
              <dd>{user?.emailVerified ? 'Verified' : 'Not verified'}</dd>
            </div>
            <div>
              <dt>Sign-in method</dt>
              <dd>{user?.provider === 'password' ? 'Email and password' : user?.provider}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{user?.roles?.join(', ') || 'applicant'}</dd>
            </div>
          </dl>
        </div>

        <div className="panel">
          <h2 className="panel-title">Change password</h2>
          <Alert tone="error">{state.error}</Alert>
          <Alert tone="success">{state.message}</Alert>
          <form className="auth-form" onSubmit={submit}>
            {user?.provider === 'password' ? (
              <Field label="Current password" htmlFor="settings-current">
                <input id="settings-current" className="input" type="password" value={form.currentPassword} onChange={update('currentPassword')} autoComplete="current-password" />
              </Field>
            ) : null}
            <Field label="New password" required htmlFor="settings-new" hint="At least 8 characters.">
              <input id="settings-new" className="input" type="password" required minLength={8} value={form.newPassword} onChange={update('newPassword')} autoComplete="new-password" />
            </Field>
            <Field label="Confirm new password" required htmlFor="settings-confirm">
              <input id="settings-confirm" className="input" type="password" required minLength={8} value={form.confirm} onChange={update('confirm')} autoComplete="new-password" />
            </Field>
            <button type="submit" className="btn btn-primary" disabled={state.busy}>
              {state.busy ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
