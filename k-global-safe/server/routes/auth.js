import { Router } from 'express';
import {
  ADMIN_EMAIL,
  OAUTH_PROVIDERS,
  MAIL_CONFIGURED,
  publicBaseUrl,
} from '../config.js';
import { insert, newId, one, q, update } from '../db.js';
import {
  applyRolePolicy,
  createSession,
  destroySession,
  hashPassword,
  id,
  passwordProblem,
  randomToken,
  rateLimit,
  rolesFor,
  sanitizeUser,
  sha256,
  signPayload,
  verifyPassword,
  verifyPayload,
} from '../auth.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../mail.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

function sessionUser(user, roles) {
  return sanitizeUser(user, roles);
}

async function issueVerification(req, user) {
  if (!MAIL_CONFIGURED) return { sent: false, reason: 'smtp_not_configured' };
  const token = randomToken(32);
  await insert('auth_tokens', {
    id: newId(),
    user_id: user.id,
    kind: 'verify_email',
    token_hash: sha256(token),
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date().toISOString(),
  });
  const result = await sendVerificationEmail(req, user.email, token, user.full_name || '');
  return { sent: Boolean(result.delivered), reason: result.reason };
}

router.post('/register', rateLimit({ key: 'register', max: 12 }), async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const fullName = String(req.body?.fullName || '').trim();

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!fullName || fullName.length < 2) return res.status(400).json({ error: 'Enter your full name.' });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });

  const existing = await one('select id from profiles where lower(email) = $1', [email]);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });

  const user = await insert('profiles', {
    id: newId(),
    email,
    password_hash: await hashPassword(password),
    full_name: fullName,
    phone: String(req.body?.phone || '').slice(0, 40),
    country: String(req.body?.country || '').slice(0, 80),
    city: String(req.body?.city || '').slice(0, 80),
    nationality: String(req.body?.nationality || '').slice(0, 80),
    provider: 'password',
    // Without an SMTP server the platform cannot deliver a verification link,
    // so the account is usable immediately. With SMTP configured, verification is required.
    email_verified: !MAIL_CONFIGURED,
    status: 'active',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const roles = await applyRolePolicy(user);
  const verification = await issueVerification(req, user);
  await createSession(user.id, req, res);

  return res.status(201).json({
    user: sessionUser(user, roles),
    emailDelivery: { configured: MAIL_CONFIGURED, verificationSent: verification.sent },
    admin: roles.includes('admin'),
  });
});

router.post('/login', rateLimit({ key: 'login', max: 15 }), async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  const user = await one('select * from profiles where lower(email) = $1', [email]);
  if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'This account is suspended. Please contact the administrator.' });
  }
  if (MAIL_CONFIGURED && !user.email_verified) {
    return res.status(403).json({
      error: 'Please verify your email address before signing in.',
      code: 'email_unverified',
      email: user.email,
    });
  }

  const roles = await applyRolePolicy(user);
  await createSession(user.id, req, res);
  return res.json({ user: sessionUser(user, roles), admin: roles.includes('admin') });
});

router.post('/logout', async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
});

router.get('/me', async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const roles = await rolesFor(req.user.id);
  return res.json({ user: sanitizeUser(req.user, roles) });
});

router.post('/verify-email', rateLimit({ key: 'verify', max: 20 }), async (req, res) => {
  const token = String(req.body?.token || '');
  if (!token) return res.status(400).json({ error: 'Verification token is missing.' });
  const row = await one('select * from auth_tokens where token_hash = $1 and kind = $2', [sha256(token), 'verify_email']);
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This verification link is invalid or has expired.' });
  }
  await update('auth_tokens', { id: row.id }, { used_at: new Date().toISOString() });
  const user = await update('profiles', { id: row.user_id }, { email_verified: true, updated_at: new Date().toISOString() });
  const roles = await applyRolePolicy(user);
  return res.json({ ok: true, user: sanitizeUser(user, roles) });
});

router.post('/resend-verification', rateLimit({ key: 'resend', max: 5 }), async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const user = await one('select * from profiles where lower(email) = $1', [email]);
  if (!user) return res.json({ ok: true }); // do not disclose account existence
  if (user.email_verified) return res.json({ ok: true, alreadyVerified: true });
  const result = await issueVerification(req, user);
  return res.json({ ok: true, emailDelivery: result });
});

router.post('/forgot-password', rateLimit({ key: 'forgot', max: 6 }), async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const user = await one('select * from profiles where lower(email) = $1', [email]);
  if (user && MAIL_CONFIGURED) {
    const token = randomToken(32);
    await insert('auth_tokens', {
      id: newId(),
      user_id: user.id,
      kind: 'reset_password',
      token_hash: sha256(token),
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      created_at: new Date().toISOString(),
    });
    await sendPasswordResetEmail(req, user.email, token);
  }
  return res.json({
    ok: true,
    message: MAIL_CONFIGURED
      ? 'If an account exists for that address, a password reset link has been sent.'
      : 'Password reset email is unavailable until an SMTP server is configured. Contact the administrator for assistance.',
    emailDelivery: MAIL_CONFIGURED,
  });
});

router.post('/reset-password', rateLimit({ key: 'reset', max: 10 }), async (req, res) => {
  const token = String(req.body?.token || '');
  const password = req.body?.password;
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });
  const row = await one('select * from auth_tokens where token_hash = $1 and kind = $2', [sha256(token), 'reset_password']);
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
  }
  await update('auth_tokens', { id: row.id }, { used_at: new Date().toISOString() });
  const user = await update('profiles', { id: row.user_id }, {
    password_hash: await hashPassword(password),
    updated_at: new Date().toISOString(),
  });
  await q('delete from sessions where user_id = $1', [user.id]);
  await createSession(user.id, req, res);
  const roles = await rolesFor(user.id);
  return res.json({ ok: true, user: sanitizeUser(user, roles) });
});

/* ---------------------------------- OAuth --------------------------------- */

export function oauthStatus() {
  return Object.entries(OAUTH_PROVIDERS).map(([key, provider]) => ({
    key,
    label: provider.label,
    configured: Boolean(provider.clientId && provider.clientSecret),
    requiredEnv: provider.envNames,
  }));
}

function redirectUri(req, providerKey) {
  return `${publicBaseUrl(req)}/api/auth/oauth/${providerKey}/callback`;
}

router.get('/oauth/:provider/start', (req, res) => {
  const key = String(req.params.provider || '').toLowerCase();
  const provider = OAUTH_PROVIDERS[key];
  if (!provider) return res.status(404).json({ error: 'Unknown authentication provider.' });
  if (!provider.clientId || !provider.clientSecret) {
    return res.status(501).json({
      error: `${provider.label} sign-in is not configured yet.`,
      requiredEnv: provider.envNames,
      redirectUri: redirectUri(req, key),
      instructions: `Add ${provider.envNames.join(' and ')} in Settings → Environment variables, then register the callback URL above in the ${provider.label} developer console.`,
    });
  }
  const state = signPayload({ provider: key, nonce: randomToken(8) });
  const params = new URLSearchParams({
    client_id: provider.clientId,
    redirect_uri: redirectUri(req, key),
    response_type: 'code',
    scope: provider.scope,
    state,
  });
  if (key === 'google') params.set('access_type', 'online');
  if (key === 'apple') params.set('response_mode', 'form_post');
  if (key === 'tiktok') {
    params.set('client_key', provider.clientId);
    params.delete('client_id');
  }
  return res.redirect(`${provider.authorizeUrl}?${params.toString()}`);
});

async function exchangeCode(provider, code, uri) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: uri,
  });
  if (provider.clientId && !provider.authorizeUrl.includes('tiktok')) body.set('client_id', provider.clientId);
  body.set('client_secret', provider.clientSecret);
  if (provider.authorizeUrl.includes('tiktok')) {
    body.delete('client_id');
    body.set('client_key', provider.clientId);
  }
  const response = await fetch(provider.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body,
  });
  if (!response.ok) throw new Error(`Token exchange failed (${response.status})`);
  return response.json();
}

async function fetchProfile(key, provider, token) {
  if (key === 'apple') {
    const payload = JSON.parse(Buffer.from(String(token.id_token || '').split('.')[1] || '', 'base64').toString('utf8'));
    return { sub: payload.sub, email: payload.email, name: '' };
  }
  if (key === 'tiktok') {
    const response = await fetch(
      `${provider.userInfoUrl}?fields=open_id,union_id,avatar_url,display_name`,
      { headers: { authorization: `Bearer ${token.access_token}` } },
    );
    const data = await response.json();
    const user = data?.data?.user || {};
    return { sub: user.open_id, email: '', name: user.display_name || '', avatar: user.avatar_url || '' };
  }
  const response = await fetch(provider.userInfoUrl, {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  if (!response.ok) throw new Error('Unable to read the provider profile.');
  const data = await response.json();
  return {
    sub: data.sub || data.id,
    email: data.email || '',
    name: data.name || data.global_name || data.username || '',
    avatar: data.picture || (data.avatar ? `https://cdn.discordapp.com/avatars/${data.id}/${data.avatar}.png` : ''),
    verified: data.verified_email ?? data.verified ?? false,
  };
}

router.get('/oauth/:provider/callback', async (req, res) => {
  const key = String(req.params.provider || '').toLowerCase();
  const provider = OAUTH_PROVIDERS[key];
  const fail = (message) => res.redirect(`/login?error=${encodeURIComponent(message)}`);
  try {
    if (!provider) return fail('Unknown authentication provider.');
    const state = verifyPayload(String(req.query.state || ''));
    if (!state || state.provider !== key) return fail('Sign-in session expired. Please try again.');
    const code = String(req.query.code || req.query.id_token || '');
    if (!code) return fail('The provider did not return an authorization code.');

    const token = await exchangeCode(provider, code, redirectUri(req, key));
    const profile = await fetchProfile(key, provider, token);
    const email = normalizeEmail(profile.email) || `${key}_${profile.sub}@oauth.k-global.local`;

    let user = await one('select * from profiles where lower(email) = $1', [email]);
    if (!user) {
      user = await insert('profiles', {
        id: newId(),
        email,
        full_name: profile.name || `${provider.label} member`,
        avatar_url: profile.avatar || '',
        provider: key,
        email_verified: Boolean(profile.email) && profile.verified !== false,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
    if (user.status === 'suspended') return fail('This account is suspended.');
    const roles = await applyRolePolicy(user);
    await createSession(user.id, req, res);
    return res.redirect(roles.includes('admin') ? '/admin' : '/dashboard');
  } catch (err) {
    console.error('[oauth]', key, err.message);
    return fail('We could not complete sign-in with that provider.');
  }
});

router.get('/oauth/providers', (_req, res) => res.json({ providers: oauthStatus(), adminEmailHint: ADMIN_EMAIL }));

export default router;
export { id as newIdExport };
