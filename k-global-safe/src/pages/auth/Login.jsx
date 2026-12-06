import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field } from '../../components/UI.jsx';

const PROVIDER_ICON = {
  google: 'G',
  apple: '',
  discord: 'D',
  tiktok: '♪',
};

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const next = params.get('next') || '/dashboard';
  const [providers, setProviders] = useState([]);
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(params.get('error') || '');
  const [busy, setBusy] = useState(false);
  const [providerNote, setProviderNote] = useState('');

  useEffect(() => {
    api('/auth/oauth/providers')
      .then((data) => setProviders(data.providers || []))
      .catch(() => setProviders([]));
  }, []);

  useEffect(() => {
    if (user) {
      const target = user.roles?.includes('admin') && next === '/dashboard' ? '/admin' : next;
      navigate(target, { replace: true });
    }
  }, [user, navigate, next]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const account = await login(form.email, form.password);
      const target = next && next !== '/dashboard' ? next : account.roles?.includes('admin') ? '/admin' : '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      if (err.payload?.code === 'email_unverified') {
        setError(`${err.message} Check your inbox, or resend the verification email.`);
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const startOauth = async (provider) => {
    setProviderNote('');
    setError('');
    if (!provider.configured) {
      setProviderNote(
        `${provider.label} sign-in requires ${provider.requiredEnv.join(' and ')}. Add them in Settings → Environment variables to activate this button.`,
      );
      return;
    }
    window.location.href = `/api/auth/oauth/${provider.key}/start`;
  };

  return (
    <section className="section">
      <SEO title="Sign in" description="Sign in to your K-GLOBAL AUDITION applicant account." />
      <div className="shell auth-wrap">
        <div className="auth-visual">
          <img src="/assets/studio-editorial.svg" alt="" />
          <div className="auth-visual-copy">
            <p className="eyebrow">Applicant portal</p>
            <h2 className="display">Your stage, your record.</h2>
            <p className="lede">Track applications, review status updates and manage private audition media.</p>
          </div>
        </div>

        <div className="auth-panel">
          <p className="eyebrow">Welcome back</p>
          <h1 className="display-sm">Sign in</h1>
          <Alert tone="error">{error}</Alert>
          <Alert tone="info">{providerNote}</Alert>

          <form className="auth-form" onSubmit={submit}>
            <Field label="Email address" required htmlFor="login-email">
              <input
                id="login-email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Password" required htmlFor="login-password">
              <input
                id="login-password"
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
            <div className="form-row-between">
              <Link className="link-quiet" to="/forgot-password">
                Forgot password?
              </Link>
              <Link className="link-quiet" to="/verify-email">
                Resend verification
              </Link>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="auth-divider">
            <span>or continue with</span>
          </div>
          <div className="oauth-row">
            {providers.map((provider) => (
              <button
                key={provider.key}
                type="button"
                className={`oauth-btn ${provider.configured ? '' : 'oauth-btn-pending'}`}
                onClick={() => startOauth(provider)}
                title={provider.configured ? `Continue with ${provider.label}` : `${provider.label} needs configuration`}
              >
                <span className="oauth-icon" aria-hidden="true">
                  {PROVIDER_ICON[provider.key] || provider.label[0]}
                </span>
                {provider.label}
                {!provider.configured ? <span className="oauth-dot" aria-label="not configured" /> : null}
              </button>
            ))}
            {!providers.length ? <p className="muted small">Loading sign-in providers…</p> : null}
          </div>

          <p className="auth-alt">
            New to K-GLOBAL? <Link to={`/register?next=${encodeURIComponent(next)}`}>Create an applicant account</Link>
          </p>
          <p className="mono-label auth-foot">
            {location.pathname === '/login' ? 'Secure session · httpOnly cookie · 30 days' : ''}
          </p>
        </div>
      </div>
    </section>
  );
}
