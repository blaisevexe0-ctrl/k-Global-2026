import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { PRIVATE_UPLOAD_DIR } from '../config.js';
import { insert, newId, one, q, update } from '../db.js';
import { hashPassword, requireAuth, sanitizeUser, rolesFor, verifyPassword, passwordProblem } from '../auth.js';
import { applicationUpload, validateUpload } from '../upload.js';
import { auditionState } from './public.js';

const router = Router();

const FIELDS = [
  ['profile_photo', 1],
  ['full_body', 1],
  ['audition_video', 1],
  ['vocal_video', 1],
  ['dance_video', 1],
  ['rap_video', 1],
  ['other', 4],
];

function mediaUrl(row) {
  return `/api/media/${row.id}`;
}

function shapeApplication(row, media = [], history = []) {
  return {
    id: row.id,
    auditionId: row.audition_id,
    auditionTitle: row.audition_title,
    auditionSlug: row.audition_slug,
    preferredCategory: row.preferred_category,
    status: row.status,
    fullName: row.full_name,
    stageName: row.stage_name,
    dateOfBirth: row.date_of_birth ? String(row.date_of_birth).slice(0, 10) : '',
    gender: row.gender,
    nationality: row.nationality,
    country: row.country,
    city: row.city,
    email: row.email,
    phone: row.phone,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    media: media.map((m) => ({
      id: m.id,
      kind: m.kind,
      name: m.original_name,
      mimeType: m.mime_type,
      sizeBytes: Number(m.size_bytes || 0),
      url: mediaUrl(m),
    })),
    history: history.map((h) => ({ status: h.status, note: h.note, at: h.created_at })),
  };
}

router.use(requireAuth);

router.patch('/', async (req, res) => {
  const allowed = ['full_name', 'stage_name', 'phone', 'date_of_birth', 'gender', 'nationality', 'country', 'city', 'bio'];
  const values = {};
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) values[key] = String(req.body[key]).slice(0, 500) || null;
  }
  if (!Object.keys(values).length) return res.status(400).json({ error: 'Nothing to update.' });
  values.updated_at = new Date().toISOString();
  const updated = await update('profiles', { id: req.user.id }, values);
  const roles = await rolesFor(updated.id);
  res.json({ user: sanitizeUser(updated, roles) });
});

router.post('/password', async (req, res) => {
  const current = String(req.body?.currentPassword || '');
  const next = req.body?.newPassword;
  const problem = passwordProblem(next);
  if (problem) return res.status(400).json({ error: problem });
  if (req.user.password_hash) {
    const ok = await verifyPassword(current, req.user.password_hash);
    if (!ok) return res.status(400).json({ error: 'Your current password is incorrect.' });
  }
  await update('profiles', { id: req.user.id }, {
    password_hash: await hashPassword(next),
    updated_at: new Date().toISOString(),
  });
  res.json({ ok: true });
});

router.get('/applications', async (req, res) => {
  const rows = await q(
    `select a.*, au.title as audition_title, au.slug as audition_slug
     from applications a join auditions au on au.id = a.audition_id
     where a.user_id = $1 order by a.submitted_at desc`,
    [req.user.id],
  );
  const media = rows.length
    ? await q(
      `select * from application_media where application_id = any($1::uuid[])`,
      [`{${rows.map((r) => r.id).join(',')}}`],
    )
    : [];
  res.json({
    applications: rows.map((row) =>
      shapeApplication(row, media.filter((m) => m.application_id === row.id)),
    ),
  });
});

router.get('/applications/:id', async (req, res) => {
  const row = await one(
    `select a.*, au.title as audition_title, au.slug as audition_slug
     from applications a join auditions au on au.id = a.audition_id
     where a.id = $1 and a.user_id = $2`,
    [req.params.id, req.user.id],
  );
  if (!row) return res.status(404).json({ error: 'Application not found.' });
  const media = await q('select * from application_media where application_id = $1 order by created_at asc', [row.id]);
  const history = await q(
    'select * from application_status_history where application_id = $1 order by created_at asc',
    [row.id],
  );
  res.json({ application: shapeApplication(row, media, history) });
});

router.post('/applications', applicationUpload.fields(FIELDS.map(([name, maxCount]) => ({ name, maxCount }))), async (req, res) => {
  const cleanup = () => {
    for (const list of Object.values(req.files || {})) {
      for (const file of list) fs.promises.unlink(file.path).catch(() => {});
    }
  };

  try {
    const auditionId = String(req.body?.auditionId || '');
    const audition = await one('select * from auditions where id = $1', [auditionId]);
    if (!audition) {
      cleanup();
      return res.status(400).json({ error: 'Select a valid audition.' });
    }
    if (audition.status !== 'published') {
      cleanup();
      return res.status(400).json({ error: 'This audition is not accepting applications.' });
    }
    const state = auditionState(audition);
    if (!state.isOpen) {
      cleanup();
      return res.status(400).json({ error: 'This audition is closed for applications.' });
    }

    const existing = await one('select id from applications where user_id = $1 and audition_id = $2', [
      req.user.id,
      auditionId,
    ]);
    if (existing) {
      cleanup();
      return res.status(409).json({
        error: 'You have already applied to this audition.',
        code: 'duplicate_application',
        applicationId: existing.id,
      });
    }

    const required = {
      fullName: 'Full legal name',
      dateOfBirth: 'Date of birth',
      gender: 'Gender',
      nationality: 'Nationality',
      country: 'Country',
      city: 'City',
      email: 'Email',
      phone: 'Phone number',
      preferredCategory: 'Preferred category',
    };
    const values = {};
    for (const [key, label] of Object.entries(required)) {
      const value = String(req.body?.[key] || '').trim();
      if (!value) {
        cleanup();
        return res.status(400).json({ error: `${label} is required.` });
      }
      values[key] = value.slice(0, 200);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) {
      cleanup();
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const dob = new Date(values.dateOfBirth);
    if (Number.isNaN(dob.getTime()) || dob > new Date() || dob.getFullYear() < 1900) {
      cleanup();
      return res.status(400).json({ error: 'Enter a valid date of birth.' });
    }

    const files = req.files || {};
    if (!files.profile_photo?.[0] || !files.full_body?.[0]) {
      cleanup();
      return res.status(400).json({ error: 'A profile photo and a full-body photo are required.' });
    }
    const performance = ['audition_video', 'vocal_video', 'dance_video', 'rap_video'].some((k) => files[k]?.[0]);
    if (!performance) {
      cleanup();
      return res.status(400).json({ error: 'Upload at least one audition performance video.' });
    }
    for (const [kind, list] of Object.entries(files)) {
      for (const file of list) {
        const problem = validateUpload(file, kind);
        if (problem) {
          cleanup();
          return res.status(400).json({ error: problem });
        }
      }
    }

    const applicationId = newId();
    const now = new Date().toISOString();
    const application = await insert('applications', {
      id: applicationId,
      user_id: req.user.id,
      audition_id: auditionId,
      preferred_category: values.preferredCategory,
      status: 'submitted',
      full_name: values.fullName,
      stage_name: String(req.body?.stageName || '').slice(0, 120) || null,
      date_of_birth: values.dateOfBirth,
      gender: values.gender,
      nationality: values.nationality,
      country: values.country,
      city: values.city,
      email: values.email,
      phone: values.phone,
      submitted_at: now,
      updated_at: now,
    });

    for (const [kind, list] of Object.entries(files)) {
      for (const file of list) {
        await insert('application_media', {
          id: newId(),
          application_id: applicationId,
          kind,
          file_name: path.basename(file.path),
          original_name: String(file.originalname || '').slice(0, 200),
          mime_type: file.mimetype,
          size_bytes: file.size,
          created_at: now,
        });
      }
    }

    await insert('application_status_history', {
      id: newId(),
      application_id: applicationId,
      status: 'submitted',
      note: 'Application received.',
      changed_by: req.user.id,
      created_at: now,
    });

    await insert('notifications', {
      id: newId(),
      user_id: req.user.id,
      title: `Application received — ${audition.title}`,
      body: 'Your application has been submitted and is queued for review.',
      type: 'application',
      link: `/dashboard/applications/${applicationId}`,
      created_at: now,
    });

    await insert('notifications', {
      id: newId(),
      user_id: null,
      title: `New application: ${audition.title}`,
      body: `${values.fullName} (${values.country}) applied for ${values.preferredCategory}.`,
      type: 'application',
      link: `/admin/applications/${applicationId}`,
      created_at: now,
    });

    const media = await q('select * from application_media where application_id = $1', [applicationId]);
    return res.status(201).json({
      application: shapeApplication({ ...application, audition_title: audition.title, audition_slug: audition.slug }, media, [
        { status: 'submitted', note: 'Application received.', created_at: now },
      ]),
    });
  } catch (err) {
    cleanup();
    if (String(err.message).includes('duplicate key')) {
      return res.status(409).json({ error: 'You have already applied to this audition.', code: 'duplicate_application' });
    }
    throw err;
  }
});

router.get('/notifications', async (req, res) => {
  const rows = await q(
    `select * from notifications where user_id = $1 or user_id is null order by created_at desc limit 50`,
    [req.user.id],
  );
  res.json({
    notifications: rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      type: n.type,
      link: n.link,
      read: Boolean(n.read_at),
      createdAt: n.created_at,
    })),
    unread: rows.filter((n) => !n.read_at).length,
  });
});

router.post('/notifications/read', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((v) => typeof v === 'string') : [];
  if (ids.length) {
    await q('update notifications set read_at = now() where user_id = $1 and id = any($2::uuid[])', [
      req.user.id,
      `{${ids.join(',')}}`,
    ]);
  } else {
    await q('update notifications set read_at = now() where user_id = $1 and read_at is null', [req.user.id]);
  }
  res.json({ ok: true });
});

export default router;

/** Private applicant media — only the owner or an administrator may read it. */
export const mediaRouter = Router();
mediaRouter.get('/:id', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  const row = await one('select * from application_media where id = $1', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'Media not found.' });
  const owner = await one('select user_id from applications where id = $1', [row.application_id]);
  const admin = req.roles?.includes('admin');
  if (!admin && owner?.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You do not have access to this file.' });
  }
  const filePath = path.join(PRIVATE_UPLOAD_DIR, path.basename(row.file_name));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File is no longer available.' });
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(row.original_name || 'media')}"`);
  return res.sendFile(filePath);
});
