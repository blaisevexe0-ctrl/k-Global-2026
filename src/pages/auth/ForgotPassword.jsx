import { useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { Alert, Field } from '../../components/UI.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, message: '', error: '' });

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, message: '', error: '' });
    try {
      const data = await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setState({
        busy: false,
        error: '',
        message:
          data.message ||
          'If an account exists for that address, a password reset link is on its way. The link expires in one hour.',
      });
    } catch (err) {
      setState({ busy: false, message: '', error: err.message });
    }
  };

  return (
    <section className="section">
      <SEO title="Forgot password" description="Request a password reset link for your applicant account." />
      <div className="shell shell-narrow">
        <div className="auth-panel auth-panel-solo">
          <p className="eyebrow">Account recovery</p>
          <h1 className="display-sm">Forgot your password?</h1>
          <p className="muted">
            Enter the email address on your applicant account. We will send a secure, single-use reset link.
          </p>
          <Alert tone="error">{state.error}</Alert>
          <Alert tone="success">{state.message}</Alert>
          <form className="auth-form" onSubmit={submit}>
            <Field label="Email address" required htmlFor="forgot-email">
              <input
                id="forgot-email"
                className="input"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </Field>
            <button type="submit" className="btn btn-primary btn-block" disabled={state.busy}>
              {state.busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
          <p className="auth-alt">
            <Link to="/login">Back to sign in</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
