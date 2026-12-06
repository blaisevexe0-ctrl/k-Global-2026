import { Router } from 'express';
import { getSettings, insert, jsonParse, newId, one, q } from '../db.js';
import { sanitizeUser, rolesFor, rateLimit } from '../auth.js';
import { MAIL_CONFIGURED } from '../config.js';
import { oauthStatus } from './auth.js';

const router = Router();

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Normalise a PostgreSQL `date` value to `YYYY-MM-DD`.
 * The driver returns date columns as Date objects, whose default string form
 * ("Sat Dec 05 2026 ...") is not comparable with ISO dates.
 */
export function dateOnly(value) {
  if (!value) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const str = String(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (iso) return iso[0];
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

export function auditionState(audition) {
  const closing = dateOnly(audition.closing_date);
  const opening = dateOnly(audition.opening_date);
  const closed = closing ? closing < today() : false;
  const notOpenYet = opening ? opening > today() : false;
  const open = audition.status === 'published' && Boolean(audition.application_open) && !closed && !notOpenYet;
  return {
    isOpen: open,
    phase: closed ? 'closed' : notOpenYet ? 'upcoming' : open ? 'open' : 'closed',
    daysLeft: closing ? Math.max(0, Math.ceil((new Date(closing).getTime() - Date.now()) / 86_400_000)) : null,
  };
}

function shapeAudition(row) {
  const state = auditionState(row);
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category_slug,
    country: row.country,
    description: row.description,
    requirements: row.requirements,
    eligibility: row.eligibility,
    instructions: row.instructions,
    openingDate: dateOnly(row.opening_date),
    closingDate: dateOnly(row.closing_date),
    image: row.featured_image || '/assets/audition-stage.svg',
    status: row.status,
    featured: Boolean(row.featured),
    applicationOpen: Boolean(row.application_open),
    isOpen: state.isOpen,
    phase: state.phase,
    daysLeft: state.daysLeft,
    createdAt: row.created_at,
  };
}

export function shapeArticle(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    body: row.body,
    type: row.type,
    image: row.featured_image || '/assets/news-editorial.svg',
    published: Boolean(row.published),
    publishedAt: row.published_at || row.created_at,
    archived: Boolean(row.archived),
    createdAt: row.created_at,
  };
}

router.get('/bootstrap', async (req, res) => {
  const settings = await getSettings();
  const sections = await q('select * from homepage_sections order by sort_order asc');
  const categories = await q('select slug, name from audition_categories order by sort_order asc');
  const pages = await q('select slug, title, subtitle from pages');
  const roles = req.user ? await rolesFor(req.user.id) : [];
  res.json({
    settings,
    sections: sections.map((s) => ({
      key: s.section_key,
      title: s.title,
      visible: Boolean(s.visible),
      order: s.sort_order,
      content: jsonParse(s.content, {}),
    })),
    categories,
    pages: Object.fromEntries(pages.map((p) => [p.slug, { title: p.title, subtitle: p.subtitle }])),
    oauthProviders: oauthStatus(),
    emailConfigured: MAIL_CONFIGURED,
    user: req.user ? sanitizeUser(req.user, roles) : null,
  });
});

router.get('/auditions', async (req, res) => {
  const { category, country, status, q: search } = req.query;
  const clauses = ["status = 'published'"];
  const params = [];
  if (category && category !== 'all') {
    params.push(category);
    clauses.push(`category_slug = $${params.length}`);
  }
  if (country && country !== 'all') {
    params.push(country);
    clauses.push(`country = $${params.length}`);
  }
  if (search) {
    params.push(`%${String(search).toLowerCase()}%`);
    clauses.push(`(lower(title) like $${params.length} or lower(coalesce(description,'')) like $${params.length})`);
  }
  const rows = await q(
    `select * from auditions where ${clauses.join(' and ')} order by featured desc, closing_date asc nulls last, created_at desc`,
    params,
  );
  let shaped = rows.map(shapeAudition);
  if (status === 'open') shaped = shaped.filter((a) => a.isOpen);
  if (status === 'closed') shaped = shaped.filter((a) => !a.isOpen);
  const countries = await q(
    "select distinct country from auditions where status = 'published' and country is not null order by country",
  );
  res.json({
    auditions: shaped,
    filters: {
      categories: await q('select slug, name from audition_categories order by sort_order asc'),
      countries: countries.map((c) => c.country),
    },
  });
});

router.get('/auditions/:slug', async (req, res) => {
  const row = await one('select * from auditions where slug = $1 and status = $2', [req.params.slug, 'published']);
  if (!row) return res.status(404).json({ error: 'Audition not found.' });
  const related = await q(
    'select * from auditions where status = $1 and category_slug = $2 and id <> $3 order by closing_date asc limit 3',
    ['published', row.category_slug, row.id],
  );
  res.json({ audition: shapeAudition(row), related: related.map(shapeAudition) });
});

router.get('/artists', async (_req, res) => {
  const rows = await q('select * from artists where published = true order by sort_order asc, created_at desc');
  res.json({
    artists: rows.map((a) => ({
      id: a.id,
      name: a.name,
      slug: a.slug,
      category: a.category,
      bio: a.bio,
      photo: a.photo || '/assets/artist-portrait.svg',
    })),
  });
});

router.get('/artists/:slug', async (req, res) => {
  const row = await one('select * from artists where slug = $1 and published = true', [req.params.slug]);
  if (!row) return res.status(404).json({ error: 'Artist not found.' });
  res.json({
    artist: {
      id: row.id,
      name: row.name,
      slug: row.slug,
      category: row.category,
      bio: row.bio,
      photo: row.photo || '/assets/artist-portrait.svg',
    },
  });
});

router.get('/news', async (req, res) => {
  const type = String(req.query.type || 'news');
  const search = req.query.q ? String(req.query.q).toLowerCase() : '';
  const params = [type];
  let sql = 'select * from news where type = $1 and published = true and archived = false';
  if (search) {
    params.push(`%${search}%`);
    sql += ` and (lower(title) like $2 or lower(coalesce(excerpt,'')) like $2)`;
  }
  sql += ' order by published_at desc nulls last, created_at desc limit 60';
  const rows = await q(sql, params);
  res.json({ articles: rows.map(shapeArticle) });
});

router.get('/news/:slug', async (req, res) => {
  const row = await one('select * from news where slug = $1 and published = true', [req.params.slug]);
  if (!row) return res.status(404).json({ error: 'Article not found.' });
  const more = await q(
    'select * from news where type = $1 and published = true and id <> $2 order by published_at desc nulls last limit 3',
    [row.type, row.id],
  );
  res.json({ article: shapeArticle(row), related: more.map(shapeArticle) });
});

router.get('/faqs', async (_req, res) => {
  const rows = await q('select * from faqs where published = true order by sort_order asc, created_at asc');
  res.json({ faqs: rows.map((f) => ({ id: f.id, question: f.question, answer: f.answer })) });
});

router.get('/pages/:slug', async (req, res) => {
  const row = await one('select * from pages where slug = $1', [req.params.slug]);
  if (!row) return res.status(404).json({ error: 'Page not found.' });
  res.json({
    page: {
      slug: row.slug,
      title: row.title,
      subtitle: row.subtitle,
      body: jsonParse(row.body, []),
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
    },
  });
});

router.post('/contact', rateLimit({ key: 'contact', max: 8 }), async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
  const subject = String(req.body?.subject || '').trim().slice(0, 160);
  const message = String(req.body?.message || '').trim().slice(0, 5000);
  if (!name || !email || !subject || !message) {
    return res.status(400).json({ error: 'Please complete every field.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (message.length < 10) return res.status(400).json({ error: 'Please include a little more detail in your message.' });
  const row = await insert('contact_messages', {
    id: newId(),
    name,
    email,
    subject,
    message,
    status: 'new',
    created_at: new Date().toISOString(),
  });
  await insert('notifications', {
    id: newId(),
    user_id: null,
    title: `New contact enquiry: ${subject}`,
    body: `${name} <${email}>`,
    type: 'contact',
    link: '/admin/contact',
    created_at: new Date().toISOString(),
  });
  res.status(201).json({ ok: true, id: row.id });
});

export default router;
