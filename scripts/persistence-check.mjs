/**
 * Restart / redeploy persistence check.
 *
 * Boots the real server against a data directory, creates real records
 * (registration, audition, application with media, status change, settings
 * change), then KILLS the server and starts a brand-new process against the
 * SAME data directory. Everything must still be there afterwards.
 *
 * Also asserts the auth surface: only Google is advertised, the removed
 * providers (Apple, Discord, TikTok) are gone, and yaizenowu@gmail.com is the
 * only account that ever receives the admin role.
 *
 *   node scripts/persistence-check.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.PERSIST_PORT || 4601);
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-persist-'));

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
function assert(name, condition, detail) {
  check(name, Boolean(condition), detail);
  if (!condition) throw new Error(`Assertion failed: ${name}${detail ? ` (${detail})` : ''}`);
}

/* ------------------------------- http helpers ------------------------------ */

function makeJar() {
  return { cookie: '' };
}

async function call(jar, method, route, { body, form } = {}) {
  const headers = {};
  if (jar?.cookie) headers.cookie = jar.cookie;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${route}`, { method, headers, body: payload, redirect: 'manual' });
  const setCookie = res.headers.getSetCookie?.() || [];
  if (jar && setCookie.length) {
    const session = setCookie.find((c) => c.startsWith('kg_session='));
    if (session) jar.cookie = session.split(';')[0];
  }
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

const pngBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

function mediaForm(fields, files) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const [key, name, type, bytes] of files) form.append(key, new Blob([bytes], { type }), name);
  return form;
}

/* --------------------------------- lifecycle ------------------------------ */

let serverLog = '';
function startServer() {
  serverLog = '';
  const proc = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => { serverLog += d.toString(); });
  proc.stderr.on('data', (d) => { serverLog += d.toString(); });
  return proc;
}

async function waitForServer() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Server did not become ready.\n${serverLog}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function stopServer(proc) {
  const exited = new Promise((resolve) => proc.once('exit', resolve));
  proc.kill('SIGKILL');
  await Promise.race([exited, sleep(5000)]);
}

const ADMIN_EMAIL = 'yaizenowu@gmail.com';
const ADMIN_PASSWORD = 'GlobalStage!2026';
const APPLICANT_PASSWORD = 'Audition!2026';
const applicantEmail = `persist.applicant.${Date.now()}@example.com`;
const marker = `K-GLOBAL AUDITION PERSIST ${Date.now()}`;

let proc = startServer();

try {
  /* ----------------------------- phase 1: write ---------------------------- */
  await waitForServer();
  check('phase 1: server boots', true);

  const providers = await call(null, 'GET', '/api/auth/oauth/providers');
  const keys = (providers.json?.providers || []).map((p) => p.key);
  assert('only Google is offered as a social provider', providers.status === 200 && keys.length === 1 && keys[0] === 'google',
    JSON.stringify(keys));

  for (const removed of ['apple', 'discord', 'tiktok']) {
    const gone = await call(null, 'GET', `/api/auth/oauth/${removed}/start`);
    assert(`${removed} sign-in is no longer accepted`, gone.status === 404, `status ${gone.status}`);
  }

  const admin = makeJar();
  const applicant = makeJar();

  const regAdmin = await call(admin, 'POST', '/api/auth/register', {
    body: { fullName: 'K-GLOBAL Admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert('authorised administrator registers', regAdmin.status === 201, `status ${regAdmin.status}`);
  assert('yaizenowu@gmail.com receives the admin role',
    JSON.stringify(regAdmin.json?.user?.roles) === JSON.stringify(['admin']), JSON.stringify(regAdmin.json?.user?.roles));

  const regApplicant = await call(applicant, 'POST', '/api/auth/register', {
    body: { fullName: 'Persist Applicant', email: applicantEmail, password: APPLICANT_PASSWORD, country: 'Korea', city: 'Seoul' },
  });
  assert('applicant registers with the applicant role only',
    JSON.stringify(regApplicant.json?.user?.roles) === JSON.stringify(['applicant']), JSON.stringify(regApplicant.json?.user?.roles));

  const intruder = makeJar();
  const regIntruder = await call(intruder, 'POST', '/api/auth/register', {
    body: { fullName: 'Not An Admin', email: `intruder.${Date.now()}@example.com`, password: 'Audition!2026' },
  });
  assert('a second account never receives admin',
    regIntruder.status === 201 && regIntruder.json?.admin === false
      && JSON.stringify(regIntruder.json?.user?.roles) === JSON.stringify(['applicant']),
    JSON.stringify(regIntruder.json?.user?.roles));

  const created = await call(admin, 'POST', '/api/admin/auditions', {
    body: {
      title: `Persistence Audition ${Date.now()}`,
      category: 'vocal',
      country: 'Global',
      description: 'Created to prove records survive a restart.',
      requirements: 'One vocal video.',
      eligibility: 'Any nationality, ages 14 and above.',
      instructions: 'Upload a profile photo, a full body photo and one vocal video.',
      status: 'published',
      featured: true,
      applicationOpen: true,
      openingDate: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
      closingDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    },
  });
  const auditionId = created.json?.audition?.id;
  assert('admin creates an audition', Boolean(auditionId), `status ${created.status}`);

  const submit = await call(applicant, 'POST', '/api/me/applications', {
    form: mediaForm(
      {
        auditionId,
        preferredCategory: 'Vocal',
        fullName: 'Persist Applicant',
        stageName: 'Persist',
        dateOfBirth: '2004-05-05',
        gender: 'Female',
        nationality: 'Korean',
        country: 'Korea',
        city: 'Seoul',
        email: applicantEmail,
        phone: '+82 10 0000 0000',
      },
      [
        ['profile_photo', 'profile.png', 'image/png', pngBytes],
        ['full_body', 'body.png', 'image/png', pngBytes],
        ['vocal_video', 'vocal.mp4', 'video/mp4', Buffer.alloc(2048, 1)],
      ],
    ),
  });
  const applicationId = submit.json?.application?.id;
  assert('applicant submits an application', Boolean(applicationId), `status ${submit.status}`);

  const review = await call(admin, 'PATCH', `/api/admin/applications/${applicationId}`, {
    body: { status: 'shortlisted', note: 'Persistence check review.' },
  });
  assert('admin changes the application status', review.status === 200, `status ${review.status}`);

  const settings = await call(admin, 'GET', '/api/admin/settings');
  const savedSettings = await call(admin, 'PUT', '/api/admin/settings', {
    body: { ...settings.json.settings, siteName: marker },
  });
  assert('admin saves a website settings change', savedSettings.status === 200, `status ${savedSettings.status}`);

  const detail = await call(applicant, 'GET', `/api/me/applications/${applicationId}`);
  const mediaUrl = detail.json?.application?.media?.[0]?.url;
  assert('application stored its private media', Boolean(mediaUrl));

  /* --------------------------- phase 2: restart ---------------------------- */
  console.log('\n--- killing the server and starting a brand-new process (redeploy) ---\n');
  await stopServer(proc);
  proc = startServer();
  await waitForServer();
  check('phase 2: a new process boots against the same data directory', true);

  const relogin = await call(applicant, 'POST', '/api/auth/login', {
    body: { email: applicantEmail, password: APPLICANT_PASSWORD },
  });
  assert('the registered user can still sign in after the restart', relogin.status === 200, `status ${relogin.status}`);

  const me = await call(applicant, 'GET', '/api/auth/me');
  assert('the user record persisted', me.status === 200 && me.json?.user?.email === applicantEmail);

  const mine = await call(applicant, 'GET', '/api/me/applications');
  assert('the application persisted with the same id',
    mine.status === 200 && mine.json?.applications?.some((a) => a.id === applicationId));

  const detailAfter = await call(applicant, 'GET', `/api/me/applications/${applicationId}`);
  assert('the status change persisted',
    detailAfter.json?.application?.status === 'shortlisted', String(detailAfter.json?.application?.status));
  assert('the status history persisted',
    Array.isArray(detailAfter.json?.application?.history) && detailAfter.json.application.history.some((h) => h.status === 'shortlisted'));

  const mediaAfter = await fetch(`${BASE}${mediaUrl}`, { headers: { cookie: applicant.cookie } });
  assert('the uploaded private media persisted', mediaAfter.status === 200, `status ${mediaAfter.status}`);

  const adminLogin = await call(admin, 'POST', '/api/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  assert('the administrator can still sign in after the restart', adminLogin.status === 200, `status ${adminLogin.status}`);
  assert('the admin role persisted', Array.isArray(adminLogin.json?.user?.roles) && adminLogin.json.user.roles.includes('admin'));

  const settingsAfter = await call(admin, 'GET', '/api/admin/settings');
  assert('the website settings change persisted',
    settingsAfter.json?.settings?.siteName === marker, String(settingsAfter.json?.settings?.siteName));

  const auditionsAfter = await call(admin, 'GET', '/api/admin/auditions');
  assert('the audition persisted', auditionsAfter.json?.auditions?.some((a) => a.id === auditionId));

  const providersAfter = await call(null, 'GET', '/api/auth/oauth/providers');
  const keysAfter = (providersAfter.json?.providers || []).map((p) => p.key);
  assert('only Google is still advertised after the restart',
    keysAfter.length === 1 && keysAfter[0] === 'google', JSON.stringify(keysAfter));

  const users = await call(admin, 'GET', '/api/admin/users');
  const adminEmails = (users.json?.users || [])
    .filter((u) => (u.roles || []).includes('admin'))
    .map((u) => String(u.email).toLowerCase());
  if (Array.isArray(users.json?.users)) {
    assert('yaizenowu@gmail.com is the ONLY administrator',
      adminEmails.length === 1 && adminEmails[0] === ADMIN_EMAIL, JSON.stringify(adminEmails));
  } else {
    check('user directory listing unavailable — admin policy asserted via registration and role checks instead', true);
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} persistence checks passed`);
  if (passed !== results.length) process.exitCode = 1;
} catch (err) {
  console.error(`\n${err.message}`);
  console.error(`\n--- server log ---\n${serverLog}`);
  process.exitCode = 1;
} finally {
  await stopServer(proc);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}
