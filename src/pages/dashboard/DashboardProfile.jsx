import { useState } from 'react';
import SEO from '../../components/SEO.jsx';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, Field } from '../../components/UI.jsx';

export default function DashboardProfile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.fullName || '',
    stage_name: user?.stageName || '',
    phone: user?.phone || '',
    date_of_birth: user?.dateOfBirth || '',
    gender: user?.gender || '',
    nationality: user?.nationality || '',
    country: user?.country || '',
    city: user?.city || '',
    bio: user?.bio || '',
  });
  const [state, setState] = useState({ busy: false, error: '', message: '' });

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: '', message: '' });
    try {
      const data = await api('/applicant', { method: 'PATCH', body: form });
      setUser(data.user);
      setState({ busy: false, error: '', message: 'Profile saved.' });
    } catch (err) {
      setState({ busy: false, error: err.message, message: '' });
    }
  };

  return (
    <>
      <SEO title="My profile" />
      <div className="dash-head">
        <div>
          <p className="eyebrow">Profile</p>
          <h1 className="display-sm">Applicant profile</h1>
          <p className="muted small">These details pre-fill your future applications.</p>
        </div>
      </div>

      <Alert tone="error">{state.error}</Alert>
      <Alert tone="success">{state.message}</Alert>

      <form className="panel" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Full legal name" htmlFor="profile-name">
            <input id="profile-name" className="input" value={form.full_name} onChange={update('full_name')} />
          </Field>
          <Field label="Stage name" htmlFor="profile-stage">
            <input id="profile-stage" className="input" value={form.stage_name} onChange={update('stage_name')} />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Date of birth" htmlFor="profile-dob">
            <input id="profile-dob" className="input" type="date" value={form.date_of_birth} onChange={update('date_of_birth')} />
          </Field>
          <Field label="Gender" htmlFor="profile-gender">
            <select id="profile-gender" className="input" value={form.gender} onChange={update('gender')}>
              <option value="">Select</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="non-binary">Non-binary</option>
              <option value="prefer-not-to-say">Prefer not to say</option>
            </select>
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Nationality" htmlFor="profile-nationality">
            <input id="profile-nationality" className="input" value={form.nationality} onChange={update('nationality')} />
          </Field>
          <Field label="Country" htmlFor="profile-country">
            <input id="profile-country" className="input" value={form.country} onChange={update('country')} />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="City" htmlFor="profile-city">
            <input id="profile-city" className="input" value={form.city} onChange={update('city')} />
          </Field>
          <Field label="Phone" htmlFor="profile-phone">
            <input id="profile-phone" className="input" value={form.phone} onChange={update('phone')} />
          </Field>
        </div>
        <Field label="About you" htmlFor="profile-bio" hint="Short introduction for the review panel.">
          <textarea id="profile-bio" className="input textarea" rows={4} value={form.bio} onChange={update('bio')} />
        </Field>
        <div className="panel-actions">
          <button type="submit" className="btn btn-primary" disabled={state.busy}>
            {state.busy ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>
    </>
  );
}
