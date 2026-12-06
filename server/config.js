import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const root = path.resolve(process.cwd());

export const DATA_DIR = process.env.DATA_DIR || path.join(root, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const PUBLIC_UPLOAD_DIR = path.join(UPLOAD_DIR, 'public');
export const PRIVATE_UPLOAD_DIR = path.join(UPLOAD_DIR, 'private');
export const DB_DIR = path.join(DATA_DIR, 'pg');

for (const dir of [DATA_DIR, UPLOAD_DIR, PUBLIC_UPLOAD_DIR, PRIVATE_UPLOAD_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const PORT = Number(process.env.PORT || 3000);
export const NODE_ENV = process.env.NODE_ENV || 'development';
export const IS_PROD = NODE_ENV === 'production';

/** The single authorised administrator account. */
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'yaizenowu@gmail.com').trim().toLowerCase();

export const SESSION_COOKIE = 'kg_session';
export const SESSION_DAYS = 30;

export const APP_SECRET =
  process.env.APP_SECRET || crypto.createHash('sha256').update(`kg-global:${DATA_DIR}:v1`).digest('hex');

/** Postgres connection string. Falls back to the embedded Postgres engine. */
export const DATABASE_URL =
  process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL || '';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_VIDEO_BYTES = 120 * 1024 * 1024; // 120MB

export const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
export const VIDEO_MIME = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'];

export const AUDITION_CATEGORIES = [
  { slug: 'global-audition', name: 'Global Audition' },
  { slug: 'online-audition', name: 'Online Audition' },
  { slug: 'vocal', name: 'Vocal' },
  { slug: 'rap', name: 'Rap' },
  { slug: 'dance', name: 'Dance' },
  { slug: 'acting', name: 'Acting' },
  { slug: 'modeling', name: 'Modeling' },
  { slug: 'special-audition', name: 'Special Audition' },
];

export const APPLICATION_STATUSES = [
  'submitted',
  'under_review',
  'shortlisted',
  'final_evaluation',
  'passed',
  'not_selected',
];

export const STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  final_evaluation: 'Final Evaluation',
  passed: 'Passed',
  not_selected: 'Not Selected',
};

export const TALENT_CATEGORIES = ['Vocal', 'Rap', 'Dance', 'Acting', 'Modeling', 'Other Talent'];

/** OAuth providers — every one is a real authorisation-code flow, enabled only when configured. */
export const OAUTH_PROVIDERS = {
  google: {
    label: 'Google',
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
    envNames: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  },
  discord: {
    label: 'Discord',
    clientId: process.env.DISCORD_CLIENT_ID || '',
    clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    userInfoUrl: 'https://discord.com/api/users/@me',
    scope: 'identify email',
    envNames: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET'],
  },
  apple: {
    label: 'Apple',
    clientId: process.env.APPLE_CLIENT_ID || '',
    clientSecret: process.env.APPLE_CLIENT_SECRET || '',
    authorizeUrl: 'https://appleid.apple.com/auth/authorize',
    tokenUrl: 'https://appleid.apple.com/auth/token',
    scope: 'name email',
    envNames: ['APPLE_CLIENT_ID', 'APPLE_CLIENT_SECRET'],
  },
  tiktok: {
    label: 'TikTok',
    clientId: process.env.TIKTOK_CLIENT_KEY || '',
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || '',
    authorizeUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
    userInfoUrl: 'https://open.tiktokapis.com/v2/user/info/',
    scope: 'user.info.basic,user.info.profile',
    envNames: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
  },
};

export const MAIL_CONFIGURED = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);

/** Which social providers have real credentials; used for startup diagnostics and the login UI. */
export function oauthSummary() {
  return Object.entries(OAUTH_PROVIDERS).map(([key, provider]) => ({
    key,
    label: provider.label,
    configured: Boolean(provider.clientId && provider.clientSecret),
    envNames: provider.envNames,
  }));
}

export function publicBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const proto = req?.headers['x-forwarded-proto']?.split(',')[0] || req?.protocol || 'http';
  const host = req?.headers['x-forwarded-host'] || req?.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}
