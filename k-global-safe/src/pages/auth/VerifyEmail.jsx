import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field } from '../../components/UI.jsx';
import { useAuth } from '../../lib/auth.jsx';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { user, refresh } = useAuth();
  const [state, setState] = useState({ busy: Boolean(token), message: '', error: '' });
  const [email, setEmail] = useState(user?.email || '');

  useEffect(() => {
    if (!token) return;
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then(async (data) => {
        setState({ busy: false, error: '', message: data.message || 'Your email address is verified. You can now sign in.' });
        await refresh();
      })
      .catch((err) => setState({ busy: false, message: '', error: err.message }));
  }, [token, refresh]);

  const resend = async (event) => {
    event.preventDefault();
    setState({ busy: true, message: '', error: '' });
    try {
      const data = await api('/auth/resend-verification', { method: 'POST', body: { email } });
      setState({ busy: false, error: '', message: data.message || 'Verification email sent.' });
    } catch (err) {
      setState({ busy: false, message: '', error: err.message });
    }
  };

  return (
    <section className="section">
      <SEO title="Verify email" description="Verify the email address on your K-GLOBAL applicant account." />
      <div className="shell shell-narrow">
        <div className="auth-panel auth-panel-solo">
          <p className="eyebrow">Email verification</p>
          <h1 className="display-sm">{token ? 'Verifying your email' : 'Resend verification'}</h1>
          <Alert tone="error">{state.error}</Alert>
          <Alert tone="success">{state.message}</Alert>
          {token ? (
            state.busy ? (
              <p className="muted">Confirming your verification link…</p>
            ) : (
              <Link className="btn btn-primary" to="/login">
                Continue to sign in
              </Link>
            )
          ) : (
            <form className="auth-form" onSubmit={resend}>
              <Field label="Email address" required htmlFor="verify-email">
                <input
                  id="verify-email"
                  className="input"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              <button type="submit" className="btn btn-primary btn-block" disabled={state.busy}>
                {state.busy ? 'Sending…' : 'Resend verification email'}
              </button>
            </form>
          )}
          <p className="auth-alt">
            <Link to="/login">Back to sign in</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
