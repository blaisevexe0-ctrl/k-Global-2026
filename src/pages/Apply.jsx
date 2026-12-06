import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO.jsx';
import { api, uploadWithProgress, formatBytes } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Field, PageLoader } from '../components/UI.jsx';

const IMAGE_MAX = 8 * 1024 * 1024;
const VIDEO_MAX = 120 * 1024 * 1024;

const MEDIA_SLOTS = [
  { key: 'profile_photo', label: 'Profile photo', kind: 'image', required: true, hint: 'Head and shoulders, clear lighting. JPG or PNG.' },
  { key: 'full_body', label: 'Full-body photo', kind: 'image', required: true, hint: 'Full length, no heavy filters. JPG or PNG.' },
  { key: 'audition_video', label: 'Audition video', kind: 'video', required: true, hint: 'Primary performance tape. MP4, MOV or WEBM.' },
  { key: 'vocal_video', label: 'Vocal video', kind: 'video', required: false, hint: 'Optional vocal performance.' },
  { key: 'dance_video', label: 'Dance video', kind: 'video', required: false, hint: 'Optional dance performance.' },
  { key: 'rap_video', label: 'Rap video', kind: 'video', required: false, hint: 'Optional rap performance.' },
  { key: 'other', label: 'Other supporting media', kind: 'any', required: false, hint: 'Portfolio, acting reel, additional material.' },
];

const TALENTS = [
  ['vocal', 'Vocal'],
  ['rap', 'Rap'],
  ['dance', 'Dance'],
  ['acting', 'Acting'],
  ['modeling', 'Modeling'],
  ['other', 'Other talent'],
];

function emptyForm(user) {
  return {
    auditionId: '',
    preferredCategory: 'vocal',
    fullName: user?.fullName || '',
    stageName: user?.stageName || '',
    dateOfBirth: user?.dateOfBirth || '',
    gender: user?.gender || '',
    nationality: user?.nationality || '',
    country: user?.country || '',
    city: user?.city || '',
    email: user?.email || '',
    phone: user?.phone || '',
  };
}

export default function Apply() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [auditions, setAuditions] = useState(null);
  const [existing, setExisting] = useState([]);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => emptyForm(user));
  const [files, setFiles] = useState({});
  const [previews, setPreviews] = useState({});
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputs = useRef({});

  useEffect(() => {
    api('/public/auditions?status=open')
      .then((data) => {
        setAuditions(data.auditions || []);
        const requested = params.get('audition');
        if (requested && data.auditions?.some((a) => a.id === requested)) {
          setForm((prev) => ({ ...prev, auditionId: requested }));
        }
      })
      .catch((err) => setError(err.message));
    api('/applicant/applications')
      .then((data) => setExisting(data.applications || []))
      .catch(() => setExisting([]));
  }, [params]);

  useEffect(() => {
    if (user && !form.fullName) setForm((prev) => ({ ...emptyForm(user), ...prev }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const selected = useMemo(
    () => (auditions || []).find((a) => a.id === form.auditionId) || null,
    [auditions, form.auditionId],
  );

  const duplicate = useMemo(
    () => existing.find((app) => app.auditionId === form.auditionId),
    [existing, form.auditionId],
  );

  const setField = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const attach = (slot) => (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    const limit = slot.kind === 'image' ? IMAGE_MAX : VIDEO_MAX;
    if (file.size > limit) {
      setError(`${slot.label} is ${formatBytes(file.size)}. The maximum size is ${formatBytes(limit)}.`);
      return;
    }
    const allowed =
      slot.kind === 'image'
        ? /^image\/(jpeg|jpg|png|webp)$/i.test(file.type)
        : slot.kind === 'video'
          ? /^video\/(mp4|quicktime|webm)$/i.test(file.type)
          : /^(image\/(jpeg|jpg|png|webp)|video\/(mp4|quicktime|webm)|application\/pdf)$/i.test(file.type);
    if (!allowed) {
      setError(`${slot.label} must be ${slot.kind === 'image' ? 'a JPG, PNG or WEBP image' : slot.kind === 'video' ? 'an MP4, MOV or WEBM video' : 'an image, video or PDF'}.`);
      return;
    }
    setFiles((prev) => ({ ...prev, [slot.key]: file }));
    setPreviews((prev) => {
      if (prev[slot.key]) URL.revokeObjectURL(prev[slot.key]);
      return { ...prev, [slot.key]: URL.createObjectURL(file) };
    });
  };

  const removeFile = (slot) => () => {
    setFiles((prev) => {
      const next = { ...prev };
      delete next[slot.key];
      return next;
    });
    setPreviews((prev) => {
      if (prev[slot.key]) URL.revokeObjectURL(prev[slot.key]);
      const next = { ...prev };
      delete next[slot.key];
      return next;
    });
    if (fileInputs.current[slot.key]) fileInputs.current[slot.key].value = '';
  };

  const stepOneValid = Boolean(form.auditionId && form.preferredCategory && !duplicate);
  const stepTwoValid = Boolean(
    form.fullName.trim() &&
      form.dateOfBirth &&
      form.gender &&
      form.nationality.trim() &&
      form.country.trim() &&
      form.city.trim() &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email) &&
      form.phone.trim(),
  );
  const performanceCount = ['audition_video', 'vocal_video', 'dance_video', 'rap_video'].filter((key) => files[key]).length;
  const stepThreeValid = Boolean(files.profile_photo && files.full_body && performanceCount > 0);

  const submit = async () => {
    setError('');
    if (!stepOneValid || !stepTwoValid || !stepThreeValid) {
      setError('Please complete every required field before submitting.');
      return;
    }
    setBusy(true);
    setProgress(0);
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    Object.entries(files).forEach(([key, file]) => body.append(key, file));
    try {
      const data = await uploadWithProgress('/applicant/applications', body, setProgress);
      navigate(`/dashboard/applications/${data.application.id}?submitted=1`, { replace: true });
    } catch (err) {
      if (err.payload?.code === 'duplicate_application') {
        setError('You have already applied to this audition. Opening your existing application…');
        setTimeout(() => navigate(`/dashboard/applications/${err.payload.applicationId}`), 1200);
      } else {
        setError(err.message);
      }
      setBusy(false);
    }
  };

  if (auditions === null) {
    return (
      <section className="section">
        <div className="shell">
          <PageLoader label="Loading open auditions" />
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <SEO title="Apply now" description="Submit your K-GLOBAL audition application with photos and performance video." />
      <div className="shell">
        <div className="page-head">
          <p className="eyebrow">Application</p>
          <h1 className="display">Apply to K-GLOBAL</h1>
          <p className="lede">
            Three steps. Personal details, your chosen audition, then private media uploads reviewed only by the
            K-GLOBAL audition panel.
          </p>
        </div>

        <ol className="stepper">
          {['Audition', 'Personal details', 'Media & review'].map((label, index) => (
            <li key={label} className={`stepper-item ${step === index + 1 ? 'is-active' : ''} ${step > index + 1 ? 'is-done' : ''}`}>
              <span className="stepper-num">{String(index + 1).padStart(2, '0')}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>

        <Alert tone="error">{error}</Alert>
        <Alert tone="info">
          {!auditions.length ? 'No auditions are currently open. Follow our news page for the next global round.' : ''}
        </Alert>

        <div className="apply-grid">
          <div className="apply-main">
            {step === 1 ? (
              <div className="panel">
                <h2 className="panel-title">Choose your audition</h2>
                <Field label="Open audition" required htmlFor="apply-audition">
                  <select id="apply-audition" className="input" value={form.auditionId} onChange={setField('auditionId')} required>
                    <option value="">Select an audition</option>
                    {auditions.map((audition) => (
                      <option key={audition.id} value={audition.id}>
                        {audition.title} — {audition.country || 'Global'}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Preferred category" required htmlFor="apply-category">
                  <div className="choice-grid" id="apply-category">
                    {TALENTS.map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`choice ${form.preferredCategory === value ? 'is-selected' : ''}`}
                        onClick={() => setForm((prev) => ({ ...prev, preferredCategory: value }))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </Field>

                {duplicate ? (
                  <Alert tone="warning">
                    You already applied to this audition.{' '}
                    <Link to={`/dashboard/applications/${duplicate.id}`}>View that application</Link>.
                  </Alert>
                ) : null}

                {selected ? (
                  <div className="selected-audition">
                    <p className="eyebrow">{selected.categoryName || selected.category}</p>
                    <h3>{selected.title}</h3>
                    <p className="muted small">
                      {selected.isOpen ? 'Applications open' : 'Closed'}
                      {selected.closingDate ? ` · Closes ${new Date(selected.closingDate).toLocaleDateString()}` : ''}
                      {selected.country ? ` · ${selected.country}` : ''}
                    </p>
                    {selected.requirements ? <p className="small">{selected.requirements}</p> : null}
                  </div>
                ) : null}

                <div className="panel-actions">
                  <button type="button" className="btn btn-primary" disabled={!stepOneValid} onClick={() => setStep(2)}>
                    Continue
                  </button>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="panel">
                <h2 className="panel-title">Personal information</h2>
                <div className="form-grid">
                  <Field label="Full legal name" required htmlFor="apply-name">
                    <input id="apply-name" className="input" required value={form.fullName} onChange={setField('fullName')} />
                  </Field>
                  <Field label="Stage name" htmlFor="apply-stage" hint="Optional.">
                    <input id="apply-stage" className="input" value={form.stageName} onChange={setField('stageName')} />
                  </Field>
                </div>
                <div className="form-grid">
                  <Field label="Date of birth" required htmlFor="apply-dob">
                    <input id="apply-dob" className="input" type="date" required max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={setField('dateOfBirth')} />
                  </Field>
                  <Field label="Gender" required htmlFor="apply-gender">
                    <select id="apply-gender" className="input" required value={form.gender} onChange={setField('gender')}>
                      <option value="">Select</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="non-binary">Non-binary</option>
                      <option value="prefer-not-to-say">Prefer not to say</option>
                    </select>
                  </Field>
                </div>
                <div className="form-grid">
                  <Field label="Nationality" required htmlFor="apply-nationality">
                    <input id="apply-nationality" className="input" required value={form.nationality} onChange={setField('nationality')} />
                  </Field>
                  <Field label="Country of residence" required htmlFor="apply-country">
                    <input id="apply-country" className="input" required value={form.country} onChange={setField('country')} />
                  </Field>
                </div>
                <div className="form-grid">
                  <Field label="City" required htmlFor="apply-city">
                    <input id="apply-city" className="input" required value={form.city} onChange={setField('city')} />
                  </Field>
                  <Field label="Phone number" required htmlFor="apply-phone">
                    <input id="apply-phone" className="input" required value={form.phone} onChange={setField('phone')} />
                  </Field>
                </div>
                <Field label="Email address" required htmlFor="apply-email" hint="We send status updates here.">
                  <input id="apply-email" className="input" type="email" required value={form.email} onChange={setField('email')} />
                </Field>
                <div className="panel-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button type="button" className="btn btn-primary" disabled={!stepTwoValid} onClick={() => setStep(3)}>
                    Continue
                  </button>
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="panel">
                <h2 className="panel-title">Media uploads</h2>
                <p className="muted small">
                  Photos up to {formatBytes(IMAGE_MAX)}, videos up to {formatBytes(VIDEO_MAX)}. Files are stored privately
                  and served only to you and the audition panel.
                </p>
                <div className="upload-grid">
                  {MEDIA_SLOTS.map((slot) => {
                    const file = files[slot.key];
                    const preview = previews[slot.key];
                    return (
                      <div key={slot.key} className={`upload-slot ${file ? 'has-file' : ''}`}>
                        <div className="upload-head">
                          <span className="mono-label">
                            {slot.label}
                            {slot.required ? ' *' : ''}
                          </span>
                          <span className="muted xsmall">{slot.hint}</span>
                        </div>
                        {file ? (
                          <div className="upload-preview">
                            {slot.kind === 'image' || file.type.startsWith('image/') ? (
                              <img src={preview} alt={`${slot.label} preview`} />
                            ) : file.type.startsWith('video/') ? (
                              <video src={preview} controls preload="metadata" />
                            ) : (
                              <div className="upload-filechip">{file.name}</div>
                            )}
                            <div className="upload-meta">
                              <span className="small">{file.name}</span>
                              <span className="muted xsmall">{formatBytes(file.size)}</span>
                            </div>
                            <div className="upload-actions">
                              <button type="button" className="btn btn-xs btn-ghost" onClick={() => fileInputs.current[slot.key]?.click()}>
                                Replace
                              </button>
                              <button type="button" className="btn btn-xs btn-ghost" onClick={removeFile(slot)}>
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button type="button" className="upload-drop" onClick={() => fileInputs.current[slot.key]?.click()}>
                            <span className="upload-plus" aria-hidden="true">+</span>
                            <span className="small">Select {slot.kind === 'image' ? 'image' : 'file'}</span>
                          </button>
                        )}
                        <input
                          ref={(node) => {
                            fileInputs.current[slot.key] = node;
                          }}
                          className="visually-hidden"
                          type="file"
                          accept={slot.kind === 'image' ? 'image/jpeg,image/png,image/webp' : slot.kind === 'video' ? 'video/mp4,video/quicktime,video/webm' : 'image/*,video/*,application/pdf'}
                          onChange={attach(slot)}
                        />
                      </div>
                    );
                  })}
                </div>

                <h2 className="panel-title panel-title-spaced">Review your application</h2>
                <dl className="review-list">
                  <div>
                    <dt>Audition</dt>
                    <dd>{selected?.title || '—'}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{TALENTS.find(([value]) => value === form.preferredCategory)?.[1] || form.preferredCategory}</dd>
                  </div>
                  <div>
                    <dt>Name</dt>
                    <dd>{form.fullName}{form.stageName ? ` (${form.stageName})` : ''}</dd>
                  </div>
                  <div>
                    <dt>Date of birth</dt>
                    <dd>{form.dateOfBirth || '—'}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{[form.city, form.country].filter(Boolean).join(', ') || '—'}</dd>
                  </div>
                  <div>
                    <dt>Contact</dt>
                    <dd>{form.email} · {form.phone}</dd>
                  </div>
                  <div>
                    <dt>Media</dt>
                    <dd>{Object.keys(files).length} file(s) attached</dd>
                  </div>
                </dl>

                {busy ? (
                  <div className="upload-progress">
                    <div className="upload-progress-bar" style={{ width: `${progress}%` }} />
                    <span className="mono-label">Uploading {progress}%</span>
                  </div>
                ) : null}

                <div className="panel-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setStep(2)} disabled={busy}>
                    Back
                  </button>
                  <button type="button" className="btn btn-primary" onClick={submit} disabled={busy || !stepThreeValid}>
                    {busy ? 'Submitting…' : 'Submit application'}
                  </button>
                </div>
                {!stepThreeValid ? (
                  <p className="muted xsmall">A profile photo, a full-body photo and at least one performance video are required.</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <aside className="apply-side">
            <div className="panel panel-quiet">
              <p className="eyebrow">Application checklist</p>
              <ul className="check-list">
                <li className={stepOneValid ? 'is-ok' : ''}>Open audition and category selected</li>
                <li className={stepTwoValid ? 'is-ok' : ''}>Legal name, birth date and contact confirmed</li>
                <li className={files.profile_photo ? 'is-ok' : ''}>Profile photo attached</li>
                <li className={files.full_body ? 'is-ok' : ''}>Full-body photo attached</li>
                <li className={performanceCount > 0 ? 'is-ok' : ''}>At least one performance video</li>
              </ul>
              <p className="muted xsmall">
                Applications cannot be edited after submission, but you can add supporting media from your dashboard while
                the audition remains open.
              </p>
            </div>
            <div className="panel panel-quiet">
              <p className="eyebrow">Privacy</p>
              <p className="small">
                Your media is private. Only the authorized K-GLOBAL administrator can open your files, and every
                download is authenticated on the server.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
