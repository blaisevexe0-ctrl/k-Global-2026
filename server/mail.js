import nodemailer from 'nodemailer';
import { MAIL_CONFIGURED, publicBaseUrl } from './config.js';

let transporter = null;

if (MAIL_CONFIGURED) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' }
      : undefined,
  });
}

export const mailStatus = () => ({
  configured: MAIL_CONFIGURED,
  from: process.env.SMTP_FROM || '',
  note: MAIL_CONFIGURED
    ? 'Transactional email is delivered through the configured SMTP server.'
    : 'SMTP is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM to enable verification and password-reset emails.',
});

export async function sendMail({ to, subject, text, html }) {
  if (!transporter) {
    console.log(`[mail:not-configured] to=${to} subject=${subject}`);
    return { delivered: false, reason: 'smtp_not_configured' };
  }
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject,
    text,
    html: html || `<pre style="font-family:system-ui;white-space:pre-wrap">${escapeHtml(text)}</pre>`,
  });
  return { delivered: true };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export async function sendVerificationEmail(req, email, token, name = '') {
  const link = `${publicBaseUrl(req)}/verify-email?token=${encodeURIComponent(token)}`;
  return sendMail({
    to: email,
    subject: 'Verify your K-GLOBAL AUDITION account',
    text: `Hello${name ? ` ${name}` : ''},\n\nConfirm your email address to activate your K-GLOBAL AUDITION account:\n${link}\n\nThis link expires in 24 hours.`,
  });
}

export async function sendPasswordResetEmail(req, email, token) {
  const link = `${publicBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
  return sendMail({
    to: email,
    subject: 'Reset your K-GLOBAL AUDITION password',
    text: `A password reset was requested for your account.\n\nSet a new password here:\n${link}\n\nThis link expires in 1 hour. If you did not request it, ignore this email.`,
  });
}
