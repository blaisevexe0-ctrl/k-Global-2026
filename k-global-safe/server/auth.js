import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { q, one, insert } from './db.js';
import {
  ADMIN_EMAIL,
  APP_SECRET,
  SESSION_COOKIE,
  SESSION_DAYS,
} from './config.js';

export const id = () => crypto.randomUUID();

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Short-lived signed value, used for OAuth state and similar one-time payloads. */
export function signPayload(payload, ttlMs = 10 * 60 * 1000) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString('base64url');
  const sig = crypto.createHmac('sha256', APP_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyPayload(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', APP_SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 11);
}

export async function verifyPassword(password, hash) {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 200) return 'Password is too long.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export async function rolesFor(userId) {
  const rows = await q('select role from user_roles where user_id = $1', [userId]);
  return rows.map((r) => r.role);
}

export async function isAdmin(userId) {
  const row = await one("select 1 as ok from user_roles where user_id = $1 and role = 'admin'", [userId]);
  return Boolean(row);
}

/**
 * Grants the admin role to the single authorised address only.
 * Every other account is an applicant, permanently.
 */
export async function applyRolePolicy(user) {
  const email = String(user.email || '').toLowerCase();
  if (email === ADMIN_EMAIL) {
    const existing = await one("select id from user_roles where user_id = $1 and role = 'admin'", [user.id]);
    if (!existing) {
      await insert('user_roles', { id: id(), user_id: user.id, role: 'admin', created_at: new Date().toISOString() });
    }
    return ['admin'];
  }
  const existing = await one("select id from user_roles where user_id = $1 and role = 'applicant'", [user.id]);
  if (!existing) {
    await insert('user_roles', { id: id(), user_id: user.id, role: 'applicant', created_at: new Date().toISOString() });
  }
  return ['applicant'];
}

export function sanitizeUser(user, roles = []) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name || '',
    stageName: user.stage_name || '',
    phone: user.phone || '',
    dateOfBirth: user.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
    gender: user.gender || '',
    nationality: user.nationality || '',
    country: user.country || '',
    city: user.city || '',
    bio: user.bio || '',
    avatarUrl: user.avatar_url || '',
    emailVerified: Boolean(user.email_verified),
    status: user.status || 'active',
    provider: user.provider || 'password',
    createdAt: user.created_at,
    roles,
    isAdmin: roles.includes('admin'),
  };
}

export async function createSession(userId, req, res) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await insert('sessions', {
    id: sha256(token),
    user_id: userId,
    user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
    ip: String(req.ip || '').slice(0, 60),
    created_at: new Date().toISOString(),
    expires_at: expires.toISOString(),
  });
  setSessionCookie(req, res, token, expires);
  return token;
}

export function setSessionCookie(req, res, token, expires) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires,
  });
}

export async function destroySession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    await q('delete from sessions where id = $1', [sha256(token)]);
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Loads req.user (profile + roles) from the session cookie, if valid. */
export async function attachUser(req, _res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) return next();
    const session = await one('select * from sessions where id = $1', [sha256(token)]);
    if (!session) return next();
    if (new Date(session.expires_at).getTime() < Date.now()) {
      await q('delete from sessions where id = $1', [session.id]);
      return next();
    }
    const user = await one('select * from profiles where id = $1', [session.user_id]);
    if (!user || user.status === 'suspended') return next();
    const roles = await rolesFor(user.id);
    req.user = user;
    req.roles = roles;
    req.userView = sanitizeUser(user, roles);
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  if (!req.roles?.includes('admin')) return res.status(403).json({ error: 'Administrator access required.' });
  return next();
}

/** Simple in-memory rate limiter for sensitive endpoints. */
const buckets = new Map();
export function rateLimit({ windowMs = 60_000, max = 20, key = 'default' } = {}) {
  return (req, res, next) => {
    const identity = `${key}:${req.ip}`;
    const now = Date.now();
    const entry = buckets.get(identity);
    if (!entry || entry.reset < now) {
      buckets.set(identity, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Please try again shortly.' });
    }
    return next();
  };
}
