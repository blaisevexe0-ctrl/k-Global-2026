import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import {
  IS_PROD,
  PORT,
  PUBLIC_UPLOAD_DIR,
  UPLOAD_DIR,
  PRIVATE_UPLOAD_DIR,
  ADMIN_EMAIL,
  MAIL_CONFIGURED,
  DATABASE_URL,
  oauthSummary,
} from './config.js';
import { initDb, dbStatus } from './db.js';
import { attachUser, requireAdmin } from './auth.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import applicantRoutes, { mediaRouter } from './routes/applicant.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, '..', 'dist');

for (const dir of [UPLOAD_DIR, PUBLIC_UPLOAD_DIR, PRIVATE_UPLOAD_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: IS_PROD
      ? {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      }
      : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  }),
);
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use('/uploads/public', express.static(PUBLIC_UPLOAD_DIR, {
  maxAge: '7d',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  const status = dbStatus();
  res.json({
    ok: true,
    ready: status.ready,
    database: status.ready ? status.mode : 'initializing',
    persistentDatabase: status.ready && status.mode === 'postgres',
    degraded: status.ready && Boolean(status.warning),
    email: MAIL_CONFIGURED,
    adminEmail: ADMIN_EMAIL,
    time: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use('/api/me', applicantRoutes);
app.use('/api/media', mediaRouter);
app.use('/api/admin', adminRoutes);

app.get('/api/admin-check', requireAdmin, (_req, res) => res.json({ ok: true }));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'That file is too large. Images up to 10MB and videos up to 120MB are supported.'
      : 'The upload could not be processed.';
    return res.status(400).json({ error: message });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  return res.status(status).json({ error: err.message || 'Unexpected server error.' });
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api|uploads).*/, (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
} else {
  app.get('/', (_req, res) => res.type('text').send('K-GLOBAL API running. Build the client with `npm run build`.'));
}

app.listen(PORT, '0.0.0.0', () => {
  // Bind the port before touching the database. Hosting probes this port while
  // a remote Postgres host may still be connecting; waiting here kept the port
  // closed and made the rollout look like a failed environment confirmation.
  console.log(`K-GLOBAL AUDITION listening on http://0.0.0.0:${PORT} (storage: initializing)`);
  console.log('[admin] authorized administrator:', ADMIN_EMAIL);
  for (const provider of oauthSummary()) {
    if (!provider.configured) console.log(`[oauth] ${provider.label} not configured — needs ${provider.envNames.join(', ')}`);
  }
});

initDb()
  .then(() => {
    const status = dbStatus();
    console.log(`[data] storage ready: ${status.mode}`);
    if (status.mode === 'postgres') {
      console.log(`[data] Durable Postgres storage in use: ${status.target}`);
    } else if (status.warning) {
      console.error('[data] DEGRADED: DATABASE_URL is set but the connection failed — serving from the embedded database.');
    } else {
      console.warn('[data] Embedded database in use. Set DATABASE_URL (Supabase Postgres) for durable storage.');
    }
  })
  .catch((err) => {
    console.error('[data] storage initialization failed:', err?.message || err);
  });
