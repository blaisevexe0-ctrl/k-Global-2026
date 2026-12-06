import { useEffect, useState } from 'react';
import SEO from '../components/SEO.jsx';
import { api } from '../lib/api.js';
import { useSite } from '../lib/site.jsx';
import { Alert, Field } from '../components/UI.jsx';

export default function Contact() {
  const { settings } = useSite();
  const [faqs, setFaqs] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState({ state: 'idle', message: '' });

  useEffect(() => {
    api('/faqs')
      .then((data) => setFaqs(data.faqs))
      .catch(() => setFaqs([]));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setStatus({ state: 'sending', message: '' });
    try {
      await api('/contact', { method: 'POST', body: form });
      setStatus({ state: 'sent', message: 'Thank you — your message has reached the K-GLOBAL audition team.' });
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setStatus({ state: 'error', message: err.message });
    }
  };

  return (
    <>
      <SEO
        title="Contact"
        description="Contact K-GLOBAL ENTERTAINMENT about auditions, applications and media enquiries."
      />
      <section className="page-hero page-hero-short">
        <img src="/assets/studio-editorial.svg" alt="" />
        <div className="page-hero-veil" />
        <div className="shell page-hero-copy">
          <p className="eyebrow">Contact</p>
          <h1 className="display">Talk to us</h1>
          <p className="lede">Audition questions, application support and partnership enquiries.</p>
        </div>
      </section>

      <section className="section">
        <div className="shell contact-grid">
          <div>
            <p className="eyebrow">Send a message</p>
            <h2 className="display">We read every enquiry</h2>
            <form className="auth-form" onSubmit={submit}>
              <Alert tone={status.state === 'error' ? 'error' : 'success'}>{status.message}</Alert>
              <div className="form-grid">
                <Field label="Name" required htmlFor="contact-name">
                  <input
                    id="contact-name"
                    className="input"
                    required
                    maxLength={120}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
                <Field label="Email" required htmlFor="contact-email">
                  <input
                    id="contact-email"
                    className="input"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Subject" required htmlFor="contact-subject">
                <input
                  id="contact-subject"
                  className="input"
                  required
                  maxLength={160}
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                />
              </Field>
              <Field label="Message" required hint="At least 10 characters." htmlFor="contact-message">
                <textarea
                  id="contact-message"
                  className="textarea"
                  rows={7}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </Field>
              <button type="submit" className="btn btn-primary" disabled={status.state === 'sending'}>
                {status.state === 'sending' ? 'Sending…' : 'Submit enquiry'}
              </button>
            </form>
          </div>

          <aside className="contact-info">
            <p className="mono-label">Audition office</p>
            <dl className="kv">
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>
                </dd>
              </div>
              {settings.contactPhone ? (
                <div>
                  <dt>Phone</dt>
                  <dd>{settings.contactPhone}</dd>
                </div>
              ) : null}
              <div>
                <dt>Address</dt>
                <dd>{settings.address}</dd>
              </div>
              <div>
                <dt>Response time</dt>
                <dd>Within 3 business days</dd>
              </div>
            </dl>
            <div className="inline-note">
              Applicant media is confidential. Never send identity documents by email — upload them through the
              application portal instead.
            </div>
          </aside>
        </div>
      </section>

      <section className="section section-alt" id="faq">
        <div className="shell shell-narrow">
          <div className="section-head">
            <div>
              <p className="eyebrow">FAQ</p>
              <h2 className="display">Frequently asked questions</h2>
            </div>
          </div>
          <div className="faq-list">
            {faqs.map((faq, index) => (
              <details key={faq.id} className="faq-item" open={index === 0}>
                <summary className="faq-q">{faq.question}</summary>
                <div className="faq-a">{faq.answer}</div>
              </details>
            ))}
            {!faqs.length ? <p className="muted">FAQs are being updated. Please send us your question above.</p> : null}
          </div>
        </div>
      </section>
    </>
  );
}
