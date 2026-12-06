import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field } from '../../components/UI.jsx';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [state, setState] = useState({ busy: false, error: '', done: false });

  const submit = async (event) => {
    event.preventDefault();
    if (form.password !== form.confirm) {
      setState({ busy: false, error: 'Passwords do not match.', done: false });
      return;
    }
    setState({ busy: true, error: '', done: false });
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password: form.password } });
      setState({ busy: false, error: '', done: true });
      setTimeout(() => navigate('/login', { replace: true }), 2200);
    } catch (err) {
      setState({ busy: false, error: err.message, done: false });
    }
  };

  return (
    <section className="section">
      <SEO title="Reset password" description="Choose a new password for your K-GLOBAL applicant account." />
      <div className="shell shell-narrow">
        <div className="auth-panel auth-panel-solo">
          <p className="eyebrow">Account recovery</p>
          <h1 className="display-sm">Choose a new password</h1>
          {!token ? (
            <>
              <Alert tone="error">This reset link is incomplete. Request a new link to continue.</Alert>
              <Link className="btn btn-primary" to="/forgot-password">
                Request a new link
              </Link>
            </>
          ) : (
            <>
              <Alert tone="error">{state.error}</Alert>
              <Alert tone="success">{state.done ? 'Password updated. Redirecting to sign in…' : ''}</Alert>
              <form className="auth-form" onSubmit={submit}>
                <Field label="New password" required htmlFor="reset-password" hint="At least 8 characters.">
                  <input
                    id="reset-password"
                    className="input"
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="Confirm new password" required htmlFor="reset-confirm">
                  <input
                    id="reset-confirm"
                    className="input"
                    type="password"
                    required
                    minLength={8}
                    value={form.confirm}
                    onChange={(event) => setForm({ ...form, confirm: event.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
                <button type="submit" className="btn btn-primary btn-block" disabled={state.busy}>
                  {state.busy ? 'Updating…' : 'Update password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
