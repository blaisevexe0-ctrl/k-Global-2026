import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SEO from '../../components/SEO.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, Field } from '../../components/UI.jsx';

const EMPTY = {
  fullName: '',
  email: '',
  password: '',
  confirm: '',
  phone: '',
  nationality: '',
  country: '',
  city: '',
};

export default function Register() {
  const { register } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const next = params.get('next') || '/dashboard';

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await register({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        phone: form.phone,
        nationality: form.nationality,
        country: form.country,
        city: form.city,
      });
      if (data.user?.roles?.includes('admin')) {
        navigate('/admin', { replace: true });
        return;
      }
      navigate(next, { replace: true });
      if (data.emailDelivery?.configured) {
        setNotice('Account created. Please check your email to verify your address.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section">
      <SEO title="Create an applicant account" description="Register for the K-GLOBAL audition applicant portal." />
      <div className="shell auth-wrap">
        <div className="auth-visual auth-visual-tall">
          <img src="/assets/audition-stage.svg" alt="" />
          <div className="auth-visual-copy">
            <p className="eyebrow">Registration</p>
            <h2 className="display">Apply with confidence.</h2>
            <ul className="value-list value-list-light">
              <li>One account for every K-GLOBAL audition</li>
              <li>Private, encrypted applicant media storage</li>
              <li>Live application status and reviewer feedback</li>
            </ul>
          </div>
        </div>

        <div className="auth-panel">
          <p className="eyebrow">Applicant registration</p>
          <h1 className="display-sm">Create your account</h1>
          <Alert tone="error">{error}</Alert>
          <Alert tone="success">{notice}</Alert>
          <form className="auth-form" onSubmit={submit}>
            <Field label="Full legal name" required htmlFor="reg-name">
              <input id="reg-name" className="input" required minLength={2} value={form.fullName} onChange={update('fullName')} autoComplete="name" />
            </Field>
            <Field label="Email address" required htmlFor="reg-email" hint="Use an address you can access — it identifies your applications.">
              <input id="reg-email" className="input" type="email" required value={form.email} onChange={update('email')} autoComplete="email" />
            </Field>
            <div className="form-grid">
              <Field label="Password" required htmlFor="reg-password" hint="At least 8 characters.">
                <input id="reg-password" className="input" type="password" required minLength={8} value={form.password} onChange={update('password')} autoComplete="new-password" />
              </Field>
              <Field label="Confirm password" required htmlFor="reg-confirm">
                <input id="reg-confirm" className="input" type="password" required minLength={8} value={form.confirm} onChange={update('confirm')} autoComplete="new-password" />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Nationality" htmlFor="reg-nationality">
                <input id="reg-nationality" className="input" value={form.nationality} onChange={update('nationality')} />
              </Field>
              <Field label="Country of residence" htmlFor="reg-country">
                <input id="reg-country" className="input" value={form.country} onChange={update('country')} />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="City" htmlFor="reg-city">
                <input id="reg-city" className="input" value={form.city} onChange={update('city')} />
              </Field>
              <Field label="Phone number" htmlFor="reg-phone">
                <input id="reg-phone" className="input" value={form.phone} onChange={update('phone')} autoComplete="tel" />
              </Field>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="auth-alt">
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
