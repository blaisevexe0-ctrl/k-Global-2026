/**
 * End-to-end API smoke test.
 *
 * Boots the real server against a throwaway data directory and exercises the
 * workflows the site depends on: public content, registration, role policy,
 * admin authorization, audition creation, application submission with media,
 * duplicate prevention and status updates.
 *
 *   node scripts/smoke.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.SMOKE_PORT || 4599);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-smoke-'));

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

/* --------------------------------- server -------------------------------- */

const server = spawn(process.execPath, ['server/index.js'], {
  cwd: path.resolve(import.meta.dirname, '..'),
  env: { ...process.env, PORT: String(PORT), DATA_DIR, NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d.toString(); });
server.stderr.on('data', (d) => { serverLog += d.toString(); });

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

function shutdown() {
  server.kill('SIGKILL');
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

/* ---------------------------------- tests -------------------------------- */

try {
  await waitForServer();
  check('server boots and reports health', true);

  const applicant = makeJar();
  const admin = makeJar();

  // Public content
  const bootstrap = await call(null, 'GET', '/api/public/bootstrap');
  assert('bootstrap returns site settings', bootstrap.status === 200 && Boolean(bootstrap.json?.settings?.siteName),
    `status ${bootstrap.status}`);
  assert('bootstrap exposes homepage sections', Array.isArray(bootstrap.json?.sections) && bootstrap.json.sections.length > 0);

  const auditions = await call(null, 'GET', '/api/public/auditions');
  assert('auditions listing responds', auditions.status === 200 && Array.isArray(auditions.json?.auditions));
  assert('audition filters include categories', Array.isArray(auditions.json?.filters?.categories));

  const news = await call(null, 'GET', '/api/public/news');
  assert('news listing responds', news.status === 200 && Array.isArray(news.json?.news));

  const artists = await call(null, 'GET', '/api/public/artists');
  assert('artists listing responds', artists.status === 200 && Array.isArray(artists.json?.artists));

  const faqs = await call(null, 'GET', '/api/public/faqs');
  assert('faq listing responds', faqs.status === 200 && Array.isArray(faqs.json?.faqs));

  // Registration + applicant role
  const regApplicant = await call(applicant, 'POST', '/api/auth/register', {
    body: {
      fullName: 'Smoke Applicant',
      email: `smoke.applicant.${Date.now()}@example.com`,
      password: 'Audition!2026',
      country: 'Korea',
      city: 'Seoul',
    },
  });
  assert('applicant registration succeeds', regApplicant.status === 201, `status ${regApplicant.status} ${regApplicant.text.slice(0, 120)}`);
  assert('applicant receives applicant role only',
    JSON.stringify(regApplicant.json?.user?.roles) === JSON.stringify(['applicant']),
    JSON.stringify(regApplicant.json?.user?.roles));
  assert('applicant is not admin', regApplicant.json?.admin === false);

  const me = await call(applicant, 'GET', '/api/auth/me');
  assert('session persists for registered applicant', me.status === 200 && me.json?.user?.email === regApplicant.json?.user?.email);

  // Applicant must not reach admin APIs
  const applicantAdmin = await call(applicant, 'GET', '/api/admin/overview');
  assert('applicant is blocked from admin API', applicantAdmin.status === 403, `status ${applicantAdmin.status}`);

  const applicantUsers = await call(applicant, 'PATCH', '/api/admin/users/00000000-0000-0000-0000-000000000000', {
    body: { role: 'admin' },
  });
  assert('applicant cannot change roles', [403, 404].includes(applicantUsers.status), `status ${applicantUsers.status}`);

  // Authorised administrator
  const adminEmail = 'yaizenowu@gmail.com';
  const regAdmin = await call(admin, 'POST', '/api/auth/register', {
    body: { fullName: 'K-GLOBAL Admin', email: adminEmail, password: 'GlobalStage!2026' },
  });
  assert('authorised administrator registers', regAdmin.status === 201, `status ${regAdmin.status} ${regAdmin.text.slice(0, 160)}`);
  assert('authorised email receives admin role', Array.isArray(regAdmin.json?.user?.roles) && regAdmin.json.user.roles.includes('admin'),
    JSON.stringify(regAdmin.json?.user?.roles));

  const overview = await call(admin, 'GET', '/api/admin/overview');
  assert('admin overview returns stats', overview.status === 200 && typeof overview.json?.stats?.applications === 'number');

  // Admin audition management
  const created = await call(admin, 'POST', '/api/admin/auditions', {
    body: {
      title: `Smoke Test Audition ${Date.now()}`,
      category: 'vocal',
      country: 'Global',
      description: 'Automated smoke test audition.',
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
  assert('admin can create an audition', created.status === 201 || created.status === 200,
    `status ${created.status} ${created.text.slice(0, 160)}`);
  const auditionId = created.json?.audition?.id;
  assert('created audition has an id', Boolean(auditionId));

  const listedAuditions = await call(admin, 'GET', '/api/admin/auditions');
  assert('admin audition list includes the new audition',
    listedAuditions.status === 200 && listedAuditions.json.auditions.some((a) => a.id === auditionId));

  // Application submission with media
  const submit = await call(applicant, 'POST', '/api/applicant/applications', {
    form: mediaForm(
      {
        auditionId,
        preferredCategory: 'Vocal',
        fullName: 'Smoke Applicant',
        stageName: 'Smoke',
        dateOfBirth: '2004-05-05',
        gender: 'Female',
        nationality: 'Korean',
        country: 'Korea',
        city: 'Seoul',
        email: 'smoke.applicant@example.com',
        phone: '+82 10 0000 0000',
      },
      [
        ['profile_photo', 'profile.png', 'image/png', pngBytes],
        ['full_body', 'body.png', 'image/png', pngBytes],
        ['vocal_video', 'vocal.mp4', 'video/mp4', Buffer.alloc(2048, 1)],
      ],
    ),
  });
  assert('application submission succeeds', submit.status === 201 || submit.status === 200,
    `status ${submit.status} ${submit.text.slice(0, 200)}`);
  const applicationId = submit.json?.application?.id;
  assert('submitted application has an id', Boolean(applicationId));
  assert('submitted application starts in submitted status', submit.json?.application?.status === 'submitted',
    String(submit.json?.application?.status));

  const duplicate = await call(applicant, 'POST', '/api/applicant/applications', {
    form: mediaForm(
      {
        auditionId,
        preferredCategory: 'Vocal',
        fullName: 'Smoke Applicant',
        dateOfBirth: '2004-05-05',
        gender: 'Female',
        nationality: 'Korean',
        country: 'Korea',
        city: 'Seoul',
        email: 'smoke.applicant@example.com',
        phone: '+82 10 0000 0000',
      },
      [
        ['profile_photo', 'profile.png', 'image/png', pngBytes],
        ['full_body', 'body.png', 'image/png', pngBytes],
        ['vocal_video', 'vocal.mp4', 'video/mp4', Buffer.alloc(2048, 1)],
      ],
    ),
  });
  assert('duplicate application is rejected', duplicate.status === 409, `status ${duplicate.status}`);

  const mine = await call(applicant, 'GET', '/api/applicant/applications');
  assert('applicant sees own application', mine.status === 200 && mine.json.applications.some((a) => a.id === applicationId));

  const detail = await call(applicant, 'GET', `/api/applicant/applications/${applicationId}`);
  assert('applicant application detail includes media', detail.status === 200 && Array.isArray(detail.json?.application?.media)
    && detail.json.application.media.length === 3, `media ${detail.json?.application?.media?.length}`);

  const mediaUrl = detail.json?.application?.media?.[0]?.url;
  const mediaFetch = await fetch(`${BASE}${mediaUrl}`, { headers: { cookie: applicant.cookie } });
  assert('owner can read private application media', mediaFetch.status === 200, `status ${mediaFetch.status}`);
  const anonMedia = await fetch(`${BASE}${mediaUrl}`);
  assert('anonymous visitor cannot read private media', [401, 403, 404].includes(anonMedia.status), `status ${anonMedia.status}`);

  // Admin review workflow
  const adminList = await call(admin, 'GET', '/api/admin/applications');
  assert('admin sees submitted applications', adminList.status === 200 && adminList.json.applications.some((a) => a.id === applicationId));

  const statusUpdate = await call(admin, 'PATCH', `/api/admin/applications/${applicationId}`, {
    body: { status: 'shortlisted', note: 'Strong vocal tone.', internalNotes: 'Smoke test review note.' },
  });
  assert('admin can update application status', statusUpdate.status === 200, `status ${statusUpdate.status} ${statusUpdate.text.slice(0, 160)}`);

  const afterReview = await call(applicant, 'GET', `/api/applicant/applications/${applicationId}`);
  assert('applicant sees updated status', afterReview.json?.application?.status === 'shortlisted',
    String(afterReview.json?.application?.status));
  assert('status history records the change',
    Array.isArray(afterReview.json?.application?.history) && afterReview.json.application.history.some((h) => h.status === 'shortlisted'));

  const notifications = await call(applicant, 'GET', '/api/applicant/notifications');
  assert('applicant receives a status notification', notifications.status === 200 && notifications.json.notifications.length > 0);

  // Content management
  const homepage = await call(admin, 'GET', '/api/admin/homepage');
  assert('admin can read homepage configuration', homepage.status === 200 && Boolean(homepage.json?.hero));

  const pages = await call(admin, 'GET', '/api/admin/pages');
  assert('admin can read editable pages', pages.status === 200 && pages.json.pages.length > 0);

  const settings = await call(admin, 'GET', '/api/admin/settings');
  assert('admin can read website settings', settings.status === 200 && Boolean(settings.json?.settings));

  const savedSettings = await call(admin, 'PUT', '/api/admin/settings', {
    body: { ...settings.json.settings, siteName: 'K-GLOBAL AUDITION' },
  });
  assert('admin can save website settings', savedSettings.status === 200, `status ${savedSettings.status}`);

  const artist = await call(admin, 'POST', '/api/admin/artists', {
    body: { name: 'Smoke Roster Artist', category: 'Artist', bio: 'Placeholder roster entry.', published: false },
  });
  assert('admin can create an artist profile', [200, 201].includes(artist.status), `status ${artist.status}`);

  const contact = await call(null, 'POST', '/api/public/contact', {
    body: { name: 'Visitor', email: 'visitor@example.com', subject: 'Question', message: 'How do I apply?' },
  });
  assert('contact form accepts a message', [200, 201].includes(contact.status), `status ${contact.status} ${contact.text.slice(0, 120)}`);

  const contactList = await call(admin, 'GET', '/api/admin/contact');
  assert('admin sees contact submissions', contactList.status === 200 && contactList.json.messages.length > 0);

  const logout = await call(applicant, 'POST', '/api/auth/logout');
  const afterLogout = await call(applicant, 'GET', '/api/auth/me');
  assert('logout clears the session', logout.status === 200 && afterLogout.json?.user === null);

  const failures = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failures.length}/${results.length} checks passed`);
  if (failures.length) {
    console.error('\nFailures:', failures.map((f) => f.name).join('; '));
    shutdown();
    process.exit(1);
  }
  shutdown();
  process.exit(0);
} catch (error) {
  console.error(`\nSmoke test aborted: ${error.message}`);
  if (serverLog) console.error(`\n--- server log ---\n${serverLog.slice(-4000)}`);
  shutdown();
  process.exit(1);
}
