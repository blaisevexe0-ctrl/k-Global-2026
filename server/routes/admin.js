import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_UPLOAD_DIR, APPLICATION_STATUSES } from '../config.js';
import { getSettings, insert, jsonParse, newId, one, q, saveSettings, update } from '../db.js';
import { requireAdmin, rolesFor, sanitizeUser, hashPassword } from '../auth.js';
import { assetUpload, validateUpload } from '../upload.js';

const router = Router();
router.use(requireAdmin);

const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90) || `item-${Date.now()}`;

async function uniqueSlug(table, base, ignoreId = null) {
  let slug = slugify(base);
  let attempt = 1;
  for (;;) {
    const row = await one(`select id from ${table} where slug = $1`, [slug]);
    if (!row || (ignoreId && row.id === ignoreId)) return slug;
    attempt += 1;
    slug = `${slugify(base)}-${attempt}`;
  }
}

async function notify(title, body, link, type = 'system') {
  await insert('notifications', {
    id: newId(),
    user_id: null,
    title,
    body,
    link,
    type,
    created_at: new Date().toISOString(),
  });
}

/* -------------------------------- Overview -------------------------------- */

router.get('/overview', async (_req, res) => {
  const count = async (sql, params = []) => Number((await one(sql, params))?.count || 0);
  const statusRows = await q('select status, count(*)::int as count from applications group by status');
  const recent = await q(
    `select a.id, a.full_name, a.status, a.submitted_at, au.title as audition_title
     from applications a join auditions au on au.id = a.audition_id
     order by a.submitted_at desc limit 8`,
  );
  const activity = await q('select * from notifications order by created_at desc limit 8');
  res.json({
    stats: {
      users: await count('select count(*) from profiles'),
      applicants: await count('select count(*) from profiles'),
      applications: await count('select count(*) from applications'),
      openAuditions: await count("select count(*) from auditions where status = 'published' and application_open = true"),
      closedAuditions: await count("select count(*) from auditions where status <> 'published' or application_open = false"),
      pending: await count("select count(*) from applications where status in ('submitted','under_review','final_evaluation')"),
      shortlisted: await count("select count(*) from applications where status = 'shortlisted'"),
      passed: await count("select count(*) from applications where status = 'passed'"),
      unreadMessages: await count("select count(*) from contact_messages where status = 'new'"),
      news: await count('select count(*) from news where type = $1', ['news']),
      notices: await count('select count(*) from news where type = $1', ['notice']),
    },
    statusBreakdown: Object.fromEntries(statusRows.map((r) => [r.status, Number(r.count)])),
    recentApplications: recent.map((r) => ({
      id: r.id,
      name: r.full_name,
      status: r.status,
      submittedAt: r.submitted_at,
      audition: r.audition_title,
    })),
    activity: activity.map((n) => ({ id: n.id, title: n.title, body: n.body, at: n.created_at, link: n.link })),
    statuses: APPLICATION_STATUSES,
  });
});

/* ----------------------------- Homepage manager ---------------------------- */

router.get('/homepage', async (_req, res) => {
  const settings = await getSettings();
  const sections = await q('select * from homepage_sections order by sort_order asc');
  res.json({
    hero: settings.hero || {},
    sections: sections.map((s) => ({
      id: s.id,
      key: s.section_key,
      title: s.title,
      visible: Boolean(s.visible),
      order: s.sort_order,
      content: jsonParse(s.content, {}),
    })),
  });
});

router.put('/homepage', async (req, res) => {
  const { hero, sections } = req.body || {};
  if (hero && typeof hero === 'object') {
    const current = await getSettings();
    await saveSettings({ hero: { ...(current.hero || {}), ...hero } });
  }
  if (Array.isArray(sections)) {
    for (const section of sections) {
      if (!section?.key) continue;
      const patch = {};
      if (typeof section.title === 'string') patch.title = section.title.slice(0, 200);
      if (typeof section.visible === 'boolean') patch.visible = section.visible;
      if (Number.isFinite(Number(section.order))) patch.sort_order = Number(section.order);
      if (section.content && typeof section.content === 'object') patch.content = JSON.stringify(section.content);
      if (Object.keys(patch).length) {
        await q(
          `update homepage_sections set ${Object.keys(patch).map((k, i) => `${k} = $${i + 2}`).join(', ')}
           where section_key = $1`,
          [section.key, ...Object.values(patch)],
        );
      }
    }
  }
  await notify('Homepage updated', 'Homepage content and section order were saved.', '/admin/homepage');
  res.json({ ok: true });
});

/* -------------------------------- Pages ---------------------------------- */

router.get('/pages', async (_req, res) => {
  const rows = await q('select * from pages order by slug asc');
  res.json({
    pages: rows.map((p) => ({
      slug: p.slug,
      title: p.title,
      subtitle: p.subtitle,
      body: jsonParse(p.body, []),
      seoTitle: p.seo_title,
      seoDescription: p.seo_description,
      updatedAt: p.updated_at,
    })),
  });
});

router.put('/pages/:slug', async (req, res) => {
  const existing = await one('select * from pages where slug = $1', [req.params.slug]);
  if (!existing) return res.status(404).json({ error: 'Page not found.' });
  const values = { updated_at: new Date().toISOString() };
  if (typeof req.body?.title === 'string') values.title = req.body.title.slice(0, 200);
  if (typeof req.body?.subtitle === 'string') values.subtitle = req.body.subtitle.slice(0, 400);
  if (Array.isArray(req.body?.body)) values.body = JSON.stringify(req.body.body);
  if (typeof req.body?.seoTitle === 'string') values.seo_title = req.body.seoTitle.slice(0, 200);
  if (typeof req.body?.seoDescription === 'string') values.seo_description = req.body.seoDescription.slice(0, 400);
  const page = await update('pages', { slug: req.params.slug }, values);
  await notify('Page updated', `${page.title} page content saved.`, `/admin/pages`);
  res.json({ ok: true, page: { slug: page.slug, title: page.title, subtitle: page.subtitle, body: jsonParse(page.body, []) } });
});

/* ------------------------------- Auditions ------------------------------- */

function auditionPayload(body) {
  const values = {};
  const map = {
    title: 'title',
    category: 'category_slug',
    country: 'country',
    description: 'description',
    requirements: 'requirements',
    eligibility: 'eligibility',
    instructions: 'instructions',
    featuredImage: 'featured_image',
    status: 'status',
  };
  for (const [from, to] of Object.entries(map)) {
    if (body?.[from] !== undefined) values[to] = body[from] === null ? null : String(body[from]).slice(0, 5000);
  }
  if (body?.openingDate !== undefined) values.opening_date = body.openingDate || null;
  if (body?.closingDate !== undefined) values.closing_date = body.closingDate || null;
  if (body?.featured !== undefined) values.featured = Boolean(body.featured);
  if (body?.applicationOpen !== undefined) values.application_open = Boolean(body.applicationOpen);
  return values;
}

router.get('/auditions', async (_req, res) => {
  const rows = await q('select * from auditions order by created_at desc');
  const counts = await q('select audition_id, count(*)::int as count from applications group by audition_id');
  res.json({
    auditions: rows.map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      category: a.category_slug,
      country: a.country,
      description: a.description,
      requirements: a.requirements,
      eligibility: a.eligibility,
      instructions: a.instructions,
      openingDate: a.opening_date ? String(a.opening_date).slice(0, 10) : '',
      closingDate: a.closing_date ? String(a.closing_date).slice(0, 10) : '',
      featuredImage: a.featured_image,
      status: a.status,
      featured: Boolean(a.featured),
      applicationOpen: Boolean(a.application_open),
      applications: Number(counts.find((c) => c.audition_id === a.id)?.count || 0),
      createdAt: a.created_at,
    })),
  });
});

router.post('/auditions', async (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Audition title is required.' });
  const values = auditionPayload(req.body);
  const audition = await insert('auditions', {
    id: newId(),
    slug: await uniqueSlug('auditions', req.body?.slug || title),
    title,
    category_slug: values.category_slug || 'global',
    status: values.status === 'published' ? 'published' : 'draft',
    application_open: values.application_open ?? true,
    featured: values.featured ?? false,
    country: values.country || 'Global',
    description: values.description || '',
    requirements: values.requirements || '',
    eligibility: values.eligibility || '',
    instructions: values.instructions || '',
    featured_image: values.featured_image || '/assets/audition-stage.svg',
    opening_date: values.opening_date || new Date().toISOString().slice(0, 10),
    closing_date: values.closing_date || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  await notify('Audition created', `${audition.title} was created.`, '/admin/auditions', 'audition');
  res.status(201).json({ audition });
});

router.put('/auditions/:id', async (req, res) => {
  const existing = await one('select * from auditions where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Audition not found.' });
  const values = auditionPayload(req.body);
  if (req.body?.slug) values.slug = await uniqueSlug('auditions', req.body.slug, existing.id);
  values.updated_at = new Date().toISOString();
  const audition = await update('auditions', { id: existing.id }, values);
  await notify('Audition updated', `${audition.title} was updated.`, '/admin/auditions', 'audition');
  res.json({ audition });
});

router.delete('/auditions/:id', async (req, res) => {
  const existing = await one('select * from auditions where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Audition not found.' });
  const applications = Number((await one('select count(*)::int as count from applications where audition_id = $1', [existing.id]))?.count || 0);
  if (applications > 0 && req.query.force !== 'true') {
    return res.status(409).json({
      error: `This audition has ${applications} application(s). Unpublish it instead, or confirm deletion to remove the applications.`,
      requiresConfirmation: true,
      applications,
    });
  }
  await q('delete from applications where audition_id = $1', [existing.id]);
  await q('delete from auditions where id = $1', [existing.id]);
  res.json({ ok: true });
});

/* ------------------------------ Applications ------------------------------ */

const STATUS_SET = new Set(APPLICATION_STATUSES);

router.get('/applications', async (req, res) => {
  const { status, audition, q: search } = req.query;
  const params = [];
  const clauses = [];
  if (status && status !== 'all') {
    params.push(status);
    clauses.push(`a.status = $${params.length}`);
  }
  if (audition && audition !== 'all') {
    params.push(audition);
    clauses.push(`a.audition_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${String(search).toLowerCase()}%`);
    clauses.push(`(lower(a.full_name) like $${params.length} or lower(a.email) like $${params.length} or lower(coalesce(a.stage_name,'')) like $${params.length})`);
  }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : '';
  const rows = await q(
    `select a.*, au.title as audition_title, p.email as account_email
     from applications a
     join auditions au on au.id = a.audition_id
     left join profiles p on p.id = a.user_id
     ${where} order by a.submitted_at desc limit 300`,
    params,
  );
  const media = rows.length
    ? await q('select application_id, count(*)::int as count from application_media where application_id = any($1::uuid[]) group by application_id', [
      `{${rows.map((r) => r.id).join(',')}}`,
    ])
    : [];
  res.json({
    applications: rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      stageName: r.stage_name,
      email: r.email,
      accountEmail: r.account_email,
      country: r.country,
      city: r.city,
      category: r.preferred_category,
      status: r.status,
      audition: r.audition_title,
      auditionId: r.audition_id,
      submittedAt: r.submitted_at,
      mediaCount: Number(media.find((m) => m.application_id === r.id)?.count || 0),
    })),
    auditions: (await q('select id, title from auditions order by title asc')).map((a) => ({ id: a.id, title: a.title })),
    statuses: APPLICATION_STATUSES,
  });
});

router.get('/applications/export.csv', async (_req, res) => {
  const rows = await q(
    `select a.*, au.title as audition_title from applications a join auditions au on au.id = a.audition_id order by a.submitted_at desc`,
  );
  const header = ['Application ID', 'Full name', 'Stage name', 'Email', 'Phone', 'Country', 'City', 'Nationality', 'Category', 'Audition', 'Status', 'Submitted'];
  const csv = [header, ...rows.map((r) => [
    r.id, r.full_name, r.stage_name || '', r.email, r.phone, r.country, r.city, r.nationality,
    r.preferred_category, r.audition_title, r.status, r.submitted_at,
  ])]
    .map((line) => line.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="k-global-applications.csv"');
  res.send(csv);
});

router.get('/applications/:id', async (req, res) => {
  const row = await one(
    `select a.*, au.title as audition_title, au.slug as audition_slug, p.email as account_email
     from applications a join auditions au on au.id = a.audition_id
     left join profiles p on p.id = a.user_id where a.id = $1`,
    [req.params.id],
  );
  if (!row) return res.status(404).json({ error: 'Application not found.' });
  const media = await q('select * from application_media where application_id = $1 order by created_at asc', [row.id]);
  const history = await q('select * from application_status_history where application_id = $1 order by created_at asc', [row.id]);
  res.json({
    application: {
      id: row.id,
      userId: row.user_id,
      auditionId: row.audition_id,
      audition: row.audition_title,
      auditionSlug: row.audition_slug,
      accountEmail: row.account_email,
      fullName: row.full_name,
      stageName: row.stage_name,
      dateOfBirth: row.date_of_birth ? String(row.date_of_birth).slice(0, 10) : '',
      gender: row.gender,
      nationality: row.nationality,
      country: row.country,
      city: row.city,
      email: row.email,
      phone: row.phone,
      preferredCategory: row.preferred_category,
      status: row.status,
      submittedAt: row.submitted_at,
      updatedAt: row.updated_at,
      internalNotes: row.internal_notes,
      media: media.map((m) => ({
        id: m.id, kind: m.kind, name: m.original_name, mimeType: m.mime_type,
        sizeBytes: Number(m.size_bytes || 0), url: `/api/media/${m.id}`,
      })),
      history: history.map((h) => ({ status: h.status, note: h.note, at: h.created_at })),
    },
    statuses: APPLICATION_STATUSES,
  });
});

router.patch('/applications/:id', async (req, res) => {
  const existing = await one('select * from applications where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Application not found.' });
  const values = { updated_at: new Date().toISOString() };
  const statusChanged = req.body?.status && req.body.status !== existing.status;
  if (req.body?.status) {
    if (!STATUS_SET.has(req.body.status)) return res.status(400).json({ error: 'Unknown application status.' });
    values.status = req.body.status;
  }
  if (req.body?.internalNotes !== undefined) values.internal_notes = String(req.body.internalNotes).slice(0, 5000);
  const application = await update('applications', { id: existing.id }, values);
  if (statusChanged) {
    await insert('application_status_history', {
      id: newId(),
      application_id: existing.id,
      status: values.status,
      note: String(req.body?.note || '').slice(0, 1000) || `Status updated to ${values.status}.`,
      changed_by: req.admin?.id,
      created_at: new Date().toISOString(),
    });
    if (existing.user_id) {
      await insert('notifications', {
        id: newId(),
        user_id: existing.user_id,
        title: `Application status: ${values.status.replace(/_/g, ' ')}`,
        body: `Your application for ${existing.full_name} has been updated.`,
        type: 'status',
        link: `/dashboard/applications/${existing.id}`,
        created_at: new Date().toISOString(),
      });
    }
  }
  res.json({ ok: true, application });
});

router.delete('/applications/:id', async (req, res) => {
  const existing = await one('select * from applications where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Application not found.' });
  const media = await q('select file_name from application_media where application_id = $1', [existing.id]);
  for (const m of media) fs.promises.unlink(path.join(PRIVATE_UPLOAD_DIR, path.basename(m.file_name))).catch(() => {});
  await q('delete from applications where id = $1', [existing.id]);
  res.json({ ok: true });
});

/* -------------------------------- Artists -------------------------------- */

router.get('/artists', async (_req, res) => {
  const rows = await q('select * from artists order by sort_order asc, created_at desc');
  res.json({ artists: rows.map((a) => ({ ...a, published: Boolean(a.published), photo: a.photo || '' })) });
});

router.post('/artists', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Artist name is required.' });
  const artist = await insert('artists', {
    id: newId(),
    name,
    slug: await uniqueSlug('artists', req.body?.slug || name),
    category: String(req.body?.category || 'Vocal').slice(0, 80),
    bio: String(req.body?.bio || '').slice(0, 4000),
    photo: String(req.body?.photo || '').slice(0, 500) || null,
    published: Boolean(req.body?.published),
    sort_order: Number(req.body?.sortOrder || 0),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  res.status(201).json({ artist });
});

router.put('/artists/:id', async (req, res) => {
  const existing = await one('select * from artists where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Artist not found.' });
  const values = { updated_at: new Date().toISOString() };
  if (req.body?.name !== undefined) values.name = String(req.body.name).slice(0, 160);
  if (req.body?.category !== undefined) values.category = String(req.body.category).slice(0, 80);
  if (req.body?.bio !== undefined) values.bio = String(req.body.bio).slice(0, 4000);
  if (req.body?.photo !== undefined) values.photo = String(req.body.photo).slice(0, 500) || null;
  if (req.body?.published !== undefined) values.published = Boolean(req.body.published);
  if (req.body?.sortOrder !== undefined) values.sort_order = Number(req.body.sortOrder) || 0;
  const artist = await update('artists', { id: existing.id }, values);
  res.json({ artist });
});

router.delete('/artists/:id', async (req, res) => {
  await q('delete from artists where id = $1', [req.params.id]);
  res.json({ ok: true });
});

/* ---------------------------- News & notices ----------------------------- */

function newsPayload(body) {
  const values = {};
  if (body?.title !== undefined) values.title = String(body.title).slice(0, 240);
  if (body?.excerpt !== undefined) values.excerpt = String(body.excerpt).slice(0, 600);
  if (body?.body !== undefined) values.body = String(body.body).slice(0, 20000);
  if (body?.type !== undefined) values.type = body.type === 'notice' ? 'notice' : 'news';
  if (body?.image !== undefined) values.featured_image = String(body.image).slice(0, 500) || null;
  if (body?.published !== undefined) values.published = Boolean(body.published);
  if (body?.archived !== undefined) values.archived = Boolean(body.archived);
  if (body?.publishedAt !== undefined) values.published_at = body.publishedAt || null;
  return values;
}

router.get('/news', async (req, res) => {
  const type = req.query.type === 'notice' ? 'notice' : req.query.type === 'news' ? 'news' : null;
  const rows = await q(
    `select * from news ${type ? 'where type = $1' : ''} order by created_at desc`,
    type ? [type] : [],
  );
  res.json({ articles: rows.map((n) => ({ ...n, published: Boolean(n.published), archived: Boolean(n.archived) })) });
});

router.post('/news', async (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Title is required.' });
  const values = newsPayload(req.body);
  const article = await insert('news', {
    id: newId(),
    slug: await uniqueSlug('news', req.body?.slug || title),
    title,
    excerpt: values.excerpt || '',
    body: values.body || '',
    type: values.type || 'news',
    featured_image: values.featured_image || null,
    published: values.published ?? false,
    archived: values.archived ?? false,
    published_at: values.published_at || (values.published ? new Date().toISOString() : null),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  await notify(`${article.type === 'notice' ? 'Notice' : 'Article'} created`, title, '/admin/news');
  res.status(201).json({ article });
});

router.put('/news/:id', async (req, res) => {
  const existing = await one('select * from news where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Article not found.' });
  const values = newsPayload(req.body);
  if (values.published === true && !existing.published_at) values.published_at = new Date().toISOString();
  values.updated_at = new Date().toISOString();
  const article = await update('news', { id: existing.id }, values);
  res.json({ article });
});

router.delete('/news/:id', async (req, res) => {
  await q('delete from news where id = $1', [req.params.id]);
  res.json({ ok: true });
});

/* --------------------------------- FAQs ---------------------------------- */

router.get('/faqs', async (_req, res) => {
  const rows = await q('select * from faqs order by sort_order asc, created_at asc');
  res.json({ faqs: rows.map((f) => ({ ...f, published: Boolean(f.published) })) });
});

router.post('/faqs', async (req, res) => {
  const question = String(req.body?.question || '').trim();
  const answer = String(req.body?.answer || '').trim();
  if (!question || !answer) return res.status(400).json({ error: 'Question and answer are required.' });
  const faq = await insert('faqs', {
    id: newId(),
    question: question.slice(0, 400),
    answer: answer.slice(0, 4000),
    published: req.body?.published ?? true,
    sort_order: Number(req.body?.sortOrder || 0),
    created_at: new Date().toISOString(),
  });
  res.status(201).json({ faq });
});

router.put('/faqs/:id', async (req, res) => {
  const values = {};
  if (req.body?.question !== undefined) values.question = String(req.body.question).slice(0, 400);
  if (req.body?.answer !== undefined) values.answer = String(req.body.answer).slice(0, 4000);
  if (req.body?.published !== undefined) values.published = Boolean(req.body.published);
  if (req.body?.sortOrder !== undefined) values.sort_order = Number(req.body.sortOrder) || 0;
  const faq = await update('faqs', { id: req.params.id }, values);
  if (!faq) return res.status(404).json({ error: 'FAQ not found.' });
  res.json({ faq });
});

router.delete('/faqs/:id', async (req, res) => {
  await q('delete from faqs where id = $1', [req.params.id]);
  res.json({ ok: true });
});

/* --------------------------------- Users --------------------------------- */

router.get('/users', async (req, res) => {
  const search = req.query.q ? `%${String(req.query.q).toLowerCase()}%` : null;
  const rows = await q(
    `select p.*, coalesce(array_agg(r.role) filter (where r.role is not null), '{}') as roles
     from profiles p left join user_roles r on r.user_id = p.id
     ${search ? 'where lower(p.email) like $1 or lower(coalesce(p.full_name,\'\')) like $1' : ''}
     group by p.id order by p.created_at desc limit 300`,
    search ? [search] : [],
  );
  const counts = await q('select user_id, count(*)::int as count from applications group by user_id');
  res.json({
    users: rows.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      provider: u.provider,
      status: u.status,
      emailVerified: Boolean(u.email_verified),
      roles: u.roles || [],
      applications: Number(counts.find((c) => c.user_id === u.id)?.count || 0),
      createdAt: u.created_at,
    })),
  });
});

router.patch('/users/:id', async (req, res) => {
  const existing = await one('select * from profiles where id = $1', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'User not found.' });
  const values = { updated_at: new Date().toISOString() };
  if (req.body?.status !== undefined) {
    if (!['active', 'suspended'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status.' });
    values.status = req.body.status;
  }
  if (req.body?.fullName !== undefined) values.full_name = String(req.body.fullName).slice(0, 160);
  if (Object.keys(values).length > 1) await update('profiles', { id: existing.id }, values);
  if (values.status === 'suspended') await q('delete from sessions where user_id = $1', [existing.id]);
  if (req.body?.role !== undefined) {
    const role = String(req.body.role);
    if (!['admin', 'applicant'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    if (role === 'admin' && existing.email.toLowerCase() !== (process.env.ADMIN_EMAIL || 'yaizenowu@gmail.com').toLowerCase()) {
      return res.status(403).json({ error: 'Administrator access is restricted to the authorized company account.' });
    }
    await q('delete from user_roles where user_id = $1', [existing.id]);
    await insert('user_roles', { id: newId(), user_id: existing.id, role, created_at: new Date().toISOString() });
  }
  const user = await one('select * from profiles where id = $1', [existing.id]);
  res.json({ user: sanitizeUser(user, await rolesFor(user.id)) });
});

/* --------------------------------- Media --------------------------------- */

router.get('/media', async (_req, res) => {
  const rows = await q('select * from media_assets order by created_at desc limit 200');
  res.json({
    media: rows.map((m) => ({
      id: m.id, name: m.original_name, url: `/uploads/public/${m.file_name}`,
      mimeType: m.mime_type, sizeBytes: Number(m.size_bytes || 0), createdAt: m.created_at,
    })),
  });
});

router.post('/media', assetUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });
  const problem = validateUpload(req.file);
  if (problem) {
    fs.promises.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ error: problem });
  }
  const asset = await insert('media_assets', {
    id: newId(),
    file_name: req.file.filename,
    original_name: req.file.originalname,
    mime_type: req.file.mimetype,
    size_bytes: req.file.size,
    scope: 'public',
    uploaded_by: req.admin.id,
    created_at: new Date().toISOString(),
  });
  res.status(201).json({
    asset: { id: asset.id, name: asset.original_name, url: `/uploads/public/${asset.file_name}`, mimeType: asset.mime_type },
  });
});

router.delete('/media/:id', async (req, res) => {
  const asset = await one('select * from media_assets where id = $1', [req.params.id]);
  if (!asset) return res.status(404).json({ error: 'Media not found.' });
  fs.promises.unlink(path.join(PUBLIC_UPLOAD_DIR, path.basename(asset.file_name))).catch(() => {});
  await q('delete from media_assets where id = $1', [asset.id]);
  res.json({ ok: true });
});

/* -------------------------------- Contact -------------------------------- */

router.get('/contact', async (_req, res) => {
  const rows = await q('select * from contact_messages order by created_at desc');
  res.json({ messages: rows });
});

router.patch('/contact/:id', async (req, res) => {
  const values = {};
  if (req.body?.status !== undefined) {
    if (!['new', 'read', 'archived'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status.' });
    values.status = req.body.status;
  }
  const message = await update('contact_messages', { id: req.params.id }, values);
  if (!message) return res.status(404).json({ error: 'Message not found.' });
  res.json({ message });
});

router.delete('/contact/:id', async (req, res) => {
  await q('delete from contact_messages where id = $1', [req.params.id]);
  res.json({ ok: true });
});

/* -------------------------------- Settings ------------------------------- */

router.get('/settings', async (_req, res) => res.json({ settings: await getSettings() }));

router.put('/settings', async (req, res) => {
  const body = req.body || {};
  const allowed = [
    'siteName', 'companyName', 'logoText', 'logoImage', 'favicon', 'contactEmail', 'contactPhone',
    'address', 'footerNote', 'social', 'seo', 'maintenance', 'footerLinks', 'hero',
  ];
  const patch = {};
  for (const key of allowed) if (body[key] !== undefined) patch[key] = body[key];
  if (body?.maintenance && body.maintenance.enabled) {
    patch.maintenance = {
      enabled: Boolean(body.maintenance.enabled),
      message: String(body.maintenance.message || '').slice(0, 500),
    };
  }
  const settings = await saveSettings(patch);
  await notify('Website settings updated', 'Global site settings were saved.', '/admin/settings');
  res.json({ settings });
});

/* ----------------------------- Notifications ----------------------------- */

router.get('/notifications', async (_req, res) => {
  const rows = await q('select * from notifications order by created_at desc limit 100');
  res.json({
    notifications: rows.map((n) => ({ id: n.id, title: n.title, body: n.body, type: n.type, link: n.link, read: Boolean(n.read_at), createdAt: n.created_at })),
  });
});

router.post('/notifications', async (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Announcement title is required.' });
  await insert('notifications', {
    id: newId(),
    user_id: req.body?.broadcast ? null : null,
    title: title.slice(0, 200),
    body: String(req.body?.body || '').slice(0, 1000),
    type: 'announcement',
    link: '/dashboard',
    created_at: new Date().toISOString(),
  });
  res.status(201).json({ ok: true });
});

router.post('/notifications/read', async (_req, res) => {
  await q('update notifications set read_at = now() where read_at is null');
  res.json({ ok: true });
});

/* ------------------------------- Categories ------------------------------ */

router.get('/categories', async (_req, res) => {
  res.json({ categories: await q('select * from audition_categories order by sort_order asc') });
});

router.post('/categories', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Category name is required.' });
  const category = await insert('audition_categories', {
    slug: await uniqueSlug('audition_categories', req.body?.slug || name),
    name: name.slice(0, 80),
    sort_order: Number(req.body?.sortOrder || 0),
  });
  res.status(201).json({ category });
});

router.put('/categories/:slug', async (req, res) => {
  const values = {};
  if (req.body?.name !== undefined) values.name = String(req.body.name).slice(0, 80);
  if (req.body?.sortOrder !== undefined) values.sort_order = Number(req.body.sortOrder) || 0;
  const category = await update('audition_categories', { slug: req.params.slug }, values);
  if (!category) return res.status(404).json({ error: 'Category not found.' });
  res.json({ category });
});

router.delete('/categories/:slug', async (req, res) => {
  const used = await one('select count(*)::int as count from auditions where category_slug = $1', [req.params.slug]);
  if (Number(used?.count || 0) > 0) {
    return res.status(409).json({ error: 'This category is used by existing auditions.' });
  }
  await q('delete from audition_categories where slug = $1', [req.params.slug]);
  res.json({ ok: true });
});

export default router;
