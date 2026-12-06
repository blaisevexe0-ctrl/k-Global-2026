import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { DATABASE_URL, DB_DIR, AUDITION_CATEGORIES } from './config.js';

let driver = null;
let mode = 'embedded';
let dbWarning = null;

const SCHEMA = `
create table if not exists profiles (
  id uuid primary key,
  email text not null unique,
  password_hash text,
  full_name text,
  stage_name text,
  phone text,
  date_of_birth date,
  gender text,
  nationality text,
  country text,
  city text,
  bio text,
  avatar_url text,
  provider text not null default 'password',
  email_verified boolean not null default false,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists user_roles (
  id uuid primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check (role in ('admin','applicant')),
  granted_by uuid,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table if not exists sessions (
  id text primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  user_agent text,
  ip text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists auth_tokens (
  id uuid primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists auth_tokens_hash_idx on auth_tokens(token_hash);

create table if not exists audition_categories (
  id uuid primary key,
  slug text not null unique,
  name text not null,
  sort_order integer not null default 0
);

create table if not exists auditions (
  id uuid primary key,
  title text not null,
  slug text not null unique,
  category_slug text not null,
  description text,
  requirements text,
  eligibility text,
  country text,
  opening_date date,
  closing_date date,
  instructions text,
  featured_image text,
  status text not null default 'draft',
  featured boolean not null default false,
  application_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists auditions_status_idx on auditions(status);
create index if not exists auditions_category_idx on auditions(category_slug);

create table if not exists applications (
  id uuid primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  audition_id uuid not null references auditions(id) on delete cascade,
  preferred_category text,
  status text not null default 'submitted',
  full_name text not null,
  stage_name text,
  date_of_birth date,
  gender text,
  nationality text,
  country text,
  city text,
  email text not null,
  phone text,
  internal_notes text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, audition_id)
);
create index if not exists applications_user_idx on applications(user_id);
create index if not exists applications_audition_idx on applications(audition_id);
create index if not exists applications_status_idx on applications(status);

create table if not exists application_media (
  id uuid primary key,
  application_id uuid not null references applications(id) on delete cascade,
  kind text not null,
  file_name text not null,
  original_name text,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
create index if not exists application_media_app_idx on application_media(application_id);

create table if not exists application_status_history (
  id uuid primary key,
  application_id uuid not null references applications(id) on delete cascade,
  status text not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists status_history_app_idx on application_status_history(application_id);

create table if not exists artists (
  id uuid primary key,
  name text not null,
  slug text not null unique,
  category text,
  bio text,
  photo text,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists news (
  id uuid primary key,
  title text not null,
  slug text not null unique,
  excerpt text,
  body text,
  type text not null default 'news',
  featured_image text,
  published boolean not null default false,
  published_at timestamptz,
  archived boolean not null default false,
  author_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists news_type_idx on news(type, published);

create table if not exists faqs (
  id uuid primary key,
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key,
  user_id uuid references profiles(id) on delete cascade,
  title text not null,
  body text,
  type text not null default 'info',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications(user_id);

create table if not exists contact_messages (
  id uuid primary key,
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists site_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists homepage_sections (
  id uuid primary key,
  section_key text not null unique,
  title text not null,
  visible boolean not null default true,
  sort_order integer not null default 0,
  content text
);

create table if not exists pages (
  slug text primary key,
  title text not null,
  subtitle text,
  body text,
  seo_title text,
  seo_description text,
  updated_at timestamptz not null default now()
);

create table if not exists media_assets (
  id uuid primary key,
  file_name text not null,
  original_name text,
  mime_type text,
  size_bytes bigint,
  scope text not null default 'public',
  uploaded_by uuid,
  created_at timestamptz not null default now()
);
`;

export const newId = () => crypto.randomUUID();

/** Connection target for logs: host, port and database only — never credentials. */
export function dbTarget() {
  if (!DATABASE_URL) return 'embedded (in-container)';
  try {
    const url = new URL(DATABASE_URL);
    return `${url.hostname}:${url.port || 5432}${url.pathname}`;
  } catch {
    return 'configured, unparsable URL';
  }
}

/** Removes the connection string, password and username from anything we log. */
function redact(message) {
  let text = String(message ?? '');
  if (!DATABASE_URL) return text;
  text = text.split(DATABASE_URL).join('[connection string hidden]');
  try {
    const { password, username } = new URL(DATABASE_URL);
    for (const secret of [password, password && encodeURIComponent(password)]) {
      if (secret && secret.length >= 3) text = text.split(secret).join('***');
    }
    if (username && username.length >= 3 && username !== 'postgres') {
      text = text.split(username).join('***');
    }
  } catch {
    // Unparsable URL: nothing further to strip.
  }
  return text;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectPostgres() {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    connectionString: DATABASE_URL,
    ssl: /supabase|amazonaws|neon|render|sslmode=require/i.test(DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
    max: 8,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 30000,
    allowExitOnIdle: true,
  });
  pool.on('error', (err) => console.error('[db] idle client error:', redact(err.message)));
  const client = await pool.connect();
  client.release();
  return pool;
}

/**
 * Boots the storage layer.
 *
 * When DATABASE_URL is set the app connects to Postgres, applies the schema
 * (idempotent `create table if not exists` only — existing rows are untouched)
 * and seeds first-run content. A broken connection is retried, then reported
 * without credentials; the app keeps serving on the embedded database rather
 * than crashing the container into an HTTP 503.
 */
let ready = false;
let readyResolve = null;
const readyPromise = new Promise((resolve) => { readyResolve = resolve; });

/** Resolves once the storage layer has finished booting, in either mode. */
export const dbReady = () => readyPromise;

/**
 * Boots the storage layer.
 *
 * The HTTP listener must never wait for this: hosting probes the port while a
 * remote database may still be connecting, so a slow or unreachable Postgres
 * host would otherwise keep the port closed and fail the rollout. Requests
 * that need the database await `readyPromise` instead.
 */
export async function initDb() {
  try {
    return await bootStorage();
  } finally {
    ready = true;
    if (readyResolve) {
      readyResolve();
      readyResolve = null;
    }
  }
}

async function bootStorage() {
  if (DATABASE_URL) {
    let lastError = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const pool = await connectPostgres();
        driver = {
          query: (text, params = []) => pool.query(text, params),
          exec: (sql) => pool.query(sql),
        };
        await driver.exec(SCHEMA);
        await seed();
        mode = 'postgres';
        dbWarning = null;
        console.log(`[db] Postgres connected: ${dbTarget()}`);
        return mode;
      } catch (err) {
        lastError = err;
        console.error(`[db] Postgres attempt ${attempt}/3 failed: ${redact(err.message)}`);
        if (attempt < 3) await sleep(1500 * attempt);
      }
    }
    dbWarning = redact(lastError?.message || 'unknown error');
    console.error('[db] Falling back to the embedded database so the site stays online.');
    console.error('[db] WARNING: data written now lives in the container and will not survive a restart.');
  }

  const db = await PGlite.create({ dataDir: DB_DIR });
  driver = {
    query: (text, params = []) => db.query(text, params),
    exec: (sql) => db.exec(sql),
  };
  mode = 'embedded';
  await driver.exec(SCHEMA);
  await seed();
  return mode;
}

export const dbMode = () => mode;

/** Storage status for logs and the health endpoint. Never includes credentials. */
export const dbStatus = () => ({
  mode,
  ready,
  configured: Boolean(DATABASE_URL),
  target: dbTarget(),
  warning: dbWarning,
});

async function rawQuery(text, params = []) {
  const result = await driver.query(text, params);
  return result.rows || [];
}

async function rawOne(text, params = []) {
  const rows = await rawQuery(text, params);
  return rows[0] || null;
}

export async function q(text, params = []) {
  await readyPromise;
  return rawQuery(text, params);
}

export async function one(text, params = []) {
  await readyPromise;
  return rawOne(text, params);
}

export async function exec(sql) {
  await readyPromise;
  return driver.exec(sql);
}

export async function insert(table, values) {
  const keys = Object.keys(values);
  const placeholders = keys.map((_, i) => `$${i + 1}`);
  const rows = await q(
    `insert into ${table} (${keys.join(', ')}) values (${placeholders.join(', ')}) returning *`,
    keys.map((k) => values[k]),
  );
  return rows[0];
}

export async function update(table, where, values) {
  const keys = Object.keys(values);
  const sets = keys.map((k, i) => `${k} = $${i + 1}`);
  const params = keys.map((k) => values[k]);
  const clauses = Object.keys(where).map((k) => `${k} = $${params.length + Object.keys(where).indexOf(k) + 1}`);
  Object.values(where).forEach((v) => params.push(v));
  const rows = await q(`update ${table} set ${sets.join(', ')} where ${clauses.join(' and ')} returning *`, params);
  return rows[0] || null;
}

export function jsonParse(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export async function getSettings() {
  const rows = await q('select key, value from site_settings');
  const out = {};
  for (const row of rows) out[row.key] = jsonParse(row.value, row.value);
  return out;
}

export async function saveSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    const stored = typeof value === 'string' ? value : JSON.stringify(value);
    await q(
      `insert into site_settings (key, value, updated_at) values ($1, $2, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, stored],
    );
  }
  return getSettings();
}

const DEFAULT_SETTINGS = {
  siteName: 'K-GLOBAL AUDITION',
  companyName: 'K-GLOBAL ENTERTAINMENT',
  logoText: 'K-GLOBAL',
  logoImage: '',
  favicon: '/assets/favicon.svg',
  contactEmail: 'audition@kglobal-ent.com',
  contactPhone: '+82 2 6000 1200',
  address: 'Gangnam-gu, Seoul, Republic of Korea',
  footerNote: 'K-GLOBAL ENTERTAINMENT is a global talent discovery company. Auditions, artist development and creative production.',
  social: { instagram: '', youtube: '', x: '', tiktok: '', facebook: '' },
  seo: {
    title: 'K-GLOBAL AUDITION | K-GLOBAL ENTERTAINMENT',
    description:
      'K-GLOBAL ENTERTAINMENT discovers and develops global talent. Apply to K-GLOBAL auditions in vocal, rap, dance, acting and modeling.',
    ogImage: '/assets/hero-stage.svg',
  },
  maintenance: false,
  maintenanceMessage: 'Our audition platform is temporarily under maintenance. Please return shortly.',
};

const HOMEPAGE_SECTIONS = [
  {
    key: 'hero',
    title: 'Hero',
    sort: 1,
    content: {
      eyebrow: 'K-GLOBAL ENTERTAINMENT',
      headline: 'DISCOVER THE NEXT GLOBAL STAR.',
      description: 'Your Talent. Your Future. Your Global Stage.',
      primaryCta: 'Explore Auditions',
      secondaryCta: 'Apply Now',
      mediaType: 'image',
      mediaUrl: '/assets/hero-stage.svg',
      videoUrl: '',
    },
  },
  {
    key: 'featured_auditions',
    title: 'Featured Auditions',
    sort: 2,
    content: { heading: 'Featured Auditions', subheading: 'Open calls across the world' },
  },
  {
    key: 'about',
    title: 'About K-GLOBAL',
    sort: 3,
    content: {
      heading: 'A global stage for exceptional talent',
      body:
        'K-GLOBAL ENTERTAINMENT is a talent discovery and artist development company built for a worldwide industry. We scout, train and support performers across borders — with a transparent audition process and a long-term commitment to the artists we work with.',
      image: '/assets/about-editorial.svg',
      stats: [
        { value: '24', label: 'Audition regions' },
        { value: '5', label: 'Talent divisions' },
        { value: '1:1', label: 'Applicant review' },
      ],
    },
  },
  {
    key: 'artists',
    title: 'Featured Artists and Talents',
    sort: 4,
    content: { heading: 'Roster', subheading: 'Artists and talents represented by K-GLOBAL' },
  },
  {
    key: 'news',
    title: 'Latest News',
    sort: 5,
    content: { heading: 'Latest News', subheading: 'From the company' },
  },
  {
    key: 'announcements',
    title: 'Company Announcements',
    sort: 6,
    content: { heading: 'Notice', subheading: 'Official announcements' },
  },
  {
    key: 'global',
    title: 'Global Opportunities',
    sort: 7,
    content: {
      heading: 'Global Opportunities',
      body:
        'Online auditions are reviewed in the language they are submitted. Selected applicants are invited to a live evaluation round with our A&R and performance teams.',
      regions: [
        { name: 'Seoul', detail: 'Global HQ auditions' },
        { name: 'Tokyo', detail: 'Asia-Pacific call' },
        { name: 'Los Angeles', detail: 'Americas call' },
        { name: 'London', detail: 'Europe call' },
        { name: 'Online', detail: 'Worldwide submissions' },
      ],
    },
  },
  {
    key: 'contact',
    title: 'Contact',
    sort: 8,
    content: { heading: 'Contact', subheading: 'Audition and partnership enquiries' },
  },
];

const DEFAULT_PAGES = [
  {
    slug: 'about',
    title: 'About Us',
    subtitle: 'K-GLOBAL ENTERTAINMENT',
    seo_title: 'About Us | K-GLOBAL ENTERTAINMENT',
    seo_description:
      'Learn about K-GLOBAL ENTERTAINMENT: our vision, mission, philosophy and approach to global talent discovery and artist development.',
    body: [
      {
        heading: 'Company Overview',
        body:
          'K-GLOBAL ENTERTAINMENT is an international entertainment company focused on talent discovery, artist development and creative production. Our audition platform connects performers from every continent with a professional evaluation process.',
      },
      {
        heading: 'Our Vision',
        body:
          'To build a global entertainment company where talent is discovered on merit, developed with care, and presented to the world with the craft it deserves.',
      },
      {
        heading: 'Our Mission',
        body:
          'To find exceptional performers wherever they are, give them a clear and fair audition process, and support their growth with training, production and international opportunities.',
      },
      {
        heading: 'Our Philosophy',
        body:
          'Craft over noise. We believe in patient development, honest feedback and long-term careers rather than short-lived attention.',
      },
      {
        heading: 'Global Entertainment',
        body:
          'Our work is created for a worldwide audience. We collaborate with producers, choreographers, vocal directors and visual artists across markets, and we present every artist with a consistent global identity.',
      },
      {
        heading: 'Talent Discovery',
        body:
          'Auditions are open across vocal, rap, dance, acting and modeling. Every submission is reviewed by our A&R team through a documented, multi-stage process with clear status updates for each applicant.',
      },
      {
        heading: 'Artist Development',
        body:
          'Selected talents enter a structured development track covering vocal and performance training, media coaching, styling, and release planning, with regular progress reviews.',
      },
    ],
  },
  {
    slug: 'audition',
    title: 'Audition',
    subtitle: 'Global talent search',
    seo_title: 'Auditions | K-GLOBAL AUDITION',
    seo_description: 'Browse open K-GLOBAL auditions by category and country, and submit your application online.',
    body: [
      {
        heading: 'How our auditions work',
        body:
          'Choose an open audition, prepare the required media, and submit the multi-step application. You will receive a confirmation immediately and status updates as your application moves through review.',
      },
    ],
  },
  {
    slug: 'artists',
    title: 'Artists',
    subtitle: 'Roster and talents',
    seo_title: 'Artists | K-GLOBAL ENTERTAINMENT',
    seo_description: 'Artists and talents represented by K-GLOBAL ENTERTAINMENT.',
    body: [],
  },
  {
    slug: 'news',
    title: 'News',
    subtitle: 'Company news and press',
    seo_title: 'News | K-GLOBAL ENTERTAINMENT',
    seo_description: 'The latest news from K-GLOBAL ENTERTAINMENT.',
    body: [],
  },
  {
    slug: 'notice',
    title: 'Notice',
    subtitle: 'Official announcements',
    seo_title: 'Notice | K-GLOBAL AUDITION',
    seo_description: 'Official announcements and audition notices from K-GLOBAL ENTERTAINMENT.',
    body: [],
  },
  {
    slug: 'contact',
    title: 'Contact',
    subtitle: 'Get in touch',
    seo_title: 'Contact | K-GLOBAL ENTERTAINMENT',
    seo_description: 'Contact K-GLOBAL ENTERTAINMENT for audition, partnership and press enquiries.',
    body: [],
  },
  {
    slug: 'footer',
    title: 'Footer',
    subtitle: '',
    seo_title: '',
    seo_description: '',
    body: {
      columns: [
        { title: 'Company', links: [{ label: 'About Us', href: '/about' }, { label: 'Artists', href: '/artists' }, { label: 'News', href: '/news' }] },
        { title: 'Audition', links: [{ label: 'Open Auditions', href: '/auditions' }, { label: 'Apply Now', href: '/apply' }, { label: 'FAQ', href: '/contact#faq' }] },
        { title: 'Support', links: [{ label: 'Notice', href: '/notice' }, { label: 'Contact', href: '/contact' }, { label: 'Applicant Dashboard', href: '/dashboard' }] },
      ],
    },
  },
];

const SEED_AUDITIONS = [
  {
    title: '2026 K-GLOBAL Online Audition — Vocal & Rap',
    slug: '2026-k-global-online-audition-vocal-rap',
    category_slug: 'online-audition',
    country: 'Worldwide',
    featured: true,
    opening_date: '2026-01-05',
    closing_date: '2026-12-20',
    description:
      'An open online audition for vocalists and rappers of any nationality. Submit an unedited vocal or rap video and our A&R team will review your tone, control, musicality and originality.',
    requirements:
      'One vocal or rap video, 60–90 seconds, unedited. Profile photo and full-body photo. No autotune, no lip-sync, clear audio.',
    eligibility:
      'Any nationality, ages 12 and above. Applicants under 18 require guardian consent. No prior training required.',
    instructions:
      'Complete the three-step application, upload your media, and submit. You will receive a confirmation email and can track your status in your applicant dashboard.',
  },
  {
    title: '2026 K-GLOBAL Dance Audition — Seoul',
    slug: '2026-k-global-dance-audition-seoul',
    category_slug: 'dance',
    country: 'Republic of Korea',
    featured: true,
    opening_date: '2026-02-02',
    closing_date: '2026-11-30',
    description:
      'A dance audition for performers in any style — street, contemporary, K-pop choreography or freestyle. Selected dancers are invited to a live evaluation in Seoul.',
    requirements:
      'One dance video, 60–120 seconds, single continuous take, full body visible. State your name and date at the start of the video.',
    eligibility: 'Open to all nationalities able to travel to Seoul for a live round. Ages 14 and above.',
    instructions: 'Apply online first. Shortlisted applicants receive a live-round invitation through the dashboard and email.',
  },
  {
    title: '2026 K-GLOBAL Acting & Modeling Special Audition',
    slug: '2026-k-global-acting-modeling-special-audition',
    category_slug: 'special-audition',
    country: 'Worldwide',
    featured: false,
    opening_date: '2026-03-01',
    closing_date: '2026-10-31',
    description:
      'A special audition for actors and models. Submit a monologue or a runway/posing reel, plus three natural-light photographs without heavy retouching.',
    requirements:
      'One monologue (max 90 seconds) or a posing reel (max 60 seconds). Three photographs: profile, full body, and one expression shot.',
    eligibility: 'Any nationality, ages 16 and above. Acting reel is optional for modeling applicants.',
    instructions: 'Use the special audition category in the application form. Media is stored privately and reviewed only by our casting team.',
  },
];

const SEED_NEWS = [
  {
    title: 'K-GLOBAL opens its 2026 online audition season',
    slug: 'k-global-opens-2026-online-audition-season',
    type: 'news',
    excerpt: 'Vocal and rap submissions are now open worldwide through the K-GLOBAL application platform.',
    body:
      'K-GLOBAL ENTERTAINMENT has opened its 2026 online audition season for vocalists and rappers. Applications are accepted worldwide through this platform, with every submission reviewed by our A&R team.\n\nApplicants can track their progress in the applicant dashboard, where each stage — submitted, under review, shortlisted, final evaluation — is visible with a timestamp.',
  },
  {
    title: 'A new applicant platform: transparent status at every stage',
    slug: 'new-applicant-platform-transparent-status',
    type: 'news',
    excerpt: 'Every applicant now has a personal dashboard for applications, media and status history.',
    body:
      'We have rebuilt our audition process around transparency. Each applicant receives a private dashboard with their submitted media, current status and full status history.\n\nMedia submitted for an audition is stored privately and is only accessible to the applicant and the K-GLOBAL review team.',
  },
  {
    title: 'Seoul dance audition dates confirmed',
    slug: 'seoul-dance-audition-dates-confirmed',
    type: 'notice',
    excerpt: 'The live evaluation round for the 2026 Seoul dance audition will run in two sessions.',
    body:
      'The live evaluation round for the 2026 K-GLOBAL Dance Audition in Seoul will be held in two sessions. Shortlisted applicants will receive an invitation through the dashboard with their assigned session.\n\nPlease prepare a 60-second piece and be ready for a short freestyle round.',
  },
];

const SEED_FAQS = [
  ['How do I apply for an audition?', 'Create an account, open the Auditions page, choose an open audition and complete the three-step application: personal information, audition and talent details, then media upload and review.'],
  ['Who can apply?', 'Applicants of any nationality can apply. Minimum ages vary per audition and are listed on each audition page. Applicants under 18 need guardian consent.'],
  ['What are the audition requirements?', 'Each audition lists its own requirements. In general: a clear profile photo, a full-body photo, and one performance video recorded in a single take without editing.'],
  ['What media files are accepted?', 'Images: JPG, PNG, WEBP, GIF, AVIF up to 10MB. Video: MP4, MOV, WEBM, M4V up to 120MB.'],
  ['How long does the review take?', 'Initial review usually completes within 14 days of submission. Your dashboard shows the current status and every change in the status history.'],
  ['How do I check my application status?', 'Open your applicant dashboard and select My Applications. Each application shows its current status: Submitted, Under Review, Shortlisted, Final Evaluation, Passed or Not Selected.'],
  ['I need help with my account', 'Use the Contact page and select Account support as the subject. Include the email address registered on your account.'],
];

async function seed() {
  // Uses the ungated helpers: the exported ones wait for readiness, which this
  // very function is what completes.
  const seeded = await rawOne("select value from site_settings where key = 'seeded'");
  if (seeded) return;

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await rawQuery('insert into site_settings (key, value) values ($1, $2) on conflict (key) do nothing', [
      key,
      typeof value === 'string' ? value : JSON.stringify(value),
    ]);
  }

  for (const section of HOMEPAGE_SECTIONS) {
    await rawQuery(
      `insert into homepage_sections (id, section_key, title, visible, sort_order, content)
       values ($1, $2, $3, true, $4, $5) on conflict (section_key) do nothing`,
      [newId(), section.key, section.title, section.sort, JSON.stringify(section.content)],
    );
  }

  for (const page of DEFAULT_PAGES) {
    await rawQuery(
      `insert into pages (slug, title, subtitle, body, seo_title, seo_description)
       values ($1, $2, $3, $4, $5, $6) on conflict (slug) do nothing`,
      [
        page.slug,
        page.title,
        page.subtitle,
        JSON.stringify(page.body),
        page.seo_title,
        page.seo_description,
      ],
    );
  }

  let order = 0;
  for (const category of AUDITION_CATEGORIES) {
    await rawQuery(
      `insert into audition_categories (id, slug, name, sort_order) values ($1, $2, $3, $4)
       on conflict (slug) do nothing`,
      [newId(), category.slug, category.name, order++],
    );
  }

  for (const audition of SEED_AUDITIONS) {
    await rawQuery(
      `insert into auditions (id, title, slug, category_slug, description, requirements, eligibility, country,
        opening_date, closing_date, instructions, featured_image, status, featured, application_open, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'published',$13,true,now(),now())
       on conflict (slug) do nothing`,
      [
        newId(),
        audition.title,
        audition.slug,
        audition.category_slug,
        audition.description,
        audition.requirements,
        audition.eligibility,
        audition.country,
        audition.opening_date,
        audition.closing_date,
        audition.instructions,
        '/assets/audition-stage.svg',
        audition.featured,
      ],
    );
  }

  for (const article of SEED_NEWS) {
    await rawQuery(
      `insert into news (id, title, slug, excerpt, body, type, featured_image, published, published_at, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,true,now(),now(),now()) on conflict (slug) do nothing`,
      [newId(), article.title, article.slug, article.excerpt, article.body, article.type, '/assets/news-editorial.svg'],
    );
  }

  let faqOrder = 0;
  for (const [question, answer] of SEED_FAQS) {
    await rawQuery(
      `insert into faqs (id, question, answer, sort_order, published) values ($1,$2,$3,$4,true)`,
      [newId(), question, answer, faqOrder++],
    );
  }

  await rawQuery("insert into site_settings (key, value) values ('seeded', 'true') on conflict (key) do nothing");
}
