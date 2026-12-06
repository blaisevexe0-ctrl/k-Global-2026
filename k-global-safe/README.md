# K-GLOBAL AUDITION

Corporate website, global audition platform, applicant portal and administrator console for
K-GLOBAL ENTERTAINMENT. Editorial black/white/charcoal design, responsive from 390 px up.

- **Live app:** https://je8hss49mx.dev.onappjet.com
- **Administrator:** `yaizenowu@gmail.com` (only this address is ever granted the admin role)

## Stack

| Layer | Choice |
| --- | --- |
| Front end | React 19 + Vite 8 + React Router 7 (single-page app, `src/`) |
| API | Express 5 on Node (`server/`) |
| Database | PostgreSQL — embedded PGlite by default, or a real Postgres/Supabase instance via `DATABASE_URL` |
| Auth | First-party email/password with bcrypt + signed HttpOnly session cookies, plus real OAuth 2.0 authorization-code flows for Google, Apple, Discord and TikTok |
| Uploads | Multer; applicant media is stored privately and streamed only to its owner or an admin |
| Container | Alpine multi-stage image, non-root user, port 3000 |

One process serves both the API (`/api/*`) and the built client (`dist/`), so `npm start` is all
that runs in production.

## Local development

```bash
npm install
npm run dev     # API on :3000 plus the Vite dev server
npm test        # end-to-end API smoke test (boots the server on a temp database)
npm run build   # production bundle into dist/
npm start       # serve dist/ + API on 0.0.0.0:$PORT
```

## Configuration

Everything below is optional for a running site; each variable switches on a specific capability.
Set values in **Settings → Environment variables** (they are injected at runtime, never committed).

### Database durability

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` (or `SUPABASE_DB_URL` / `POSTGRES_URL`) | Postgres connection string. Without it the app uses an embedded PGlite instance inside the container, which is **wiped whenever the container is recreated**. |

To use the existing Supabase project `nlfzqowahwlmczjhumjm`: copy its Postgres connection string
(Supabase dashboard → Project Settings → Database → Connection string → URI, including the
database password) into `DATABASE_URL`. Tables are created automatically on boot with
`create table if not exists`, so an empty database is initialised safely and existing data is
left untouched.

### Email verification, password reset and notifications

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | SMTP submission credentials. With `SMTP_HOST` and `SMTP_FROM` present, verification and reset links are emailed. |

When SMTP is not configured the app still works: registration completes without an email step
and the API reports `emailDelivery.configured: false` instead of pretending a message was sent.

### Social sign-in (real OAuth, no simulated buttons)

Each provider needs its client credentials. Buttons appear enabled only for configured providers.

| Provider | Variables |
| --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Apple | `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET` |
| Discord | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` |

Register this callback URL in each provider's developer console (exact host must match):

```
https://<your-domain>/api/auth/oauth/<google|apple|discord|tiktok>/callback
```

The API also prints the exact URL to register and the missing variable names at
`GET /api/auth/oauth/providers`.

### Other

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | `yaizenowu@gmail.com` | The single address granted the admin role after registration. |
| `APP_SECRET` | derived from `DATA_DIR` | Signing key for sessions, OAuth state and reset tokens. Set a long random value in production. |
| `PUBLIC_BASE_URL` | request host | Absolute base URL used in emails and OAuth callbacks. |
| `DATA_DIR` | `./data` | Location of the embedded database and uploads. |
| `PORT` | `3000` | HTTP port. |

## Roles and security

- Registration always creates an `applicant`. Only `ADMIN_EMAIL` is promoted to `admin`, and only
  by server code — applicants cannot change their own roles (`PATCH /api/admin/users/:id` returns
  403 for non-admins).
- Sessions are signed HttpOnly cookies; `requireAdmin` guards every `/api/admin/*` route on the
  server, and the client guard is convenience only.
- Private application media is served through `/api/media/:id`, which checks ownership or admin
  role on every request. Anonymous requests receive 401.
- Uploads are validated for MIME type and size (images ≤ 8 MB, videos ≤ 120 MB) and stored outside
  the public asset directory.
- The client is a single-page app with no secrets: only `PORT`-scoped API calls are made.

## Routes

Public: `/`, `/about`, `/auditions`, `/auditions/:slug`, `/artists`, `/news`, `/news/:slug`,
`/notice`, `/contact`, `/faq`, `/apply`.
Auth: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`.
Applicant: `/dashboard` (overview, applications, application detail, notifications, profile,
account settings).
Admin: `/admin` (overview, homepage, pages, auditions, applications, artists, news, users, media,
contact, FAQ, settings).

API: `/api/bootstrap`, `/api/auditions`, `/api/artists`, `/api/news`, `/api/faqs`, `/api/pages/:slug`,
`/api/contact`, `/api/auth/*`, `/api/me/*`, `/api/media/:id`, `/api/admin/*`.

## Verification

`npm test` boots the real server against a temporary database and runs 41 checks covering public
content, registration and role policy, admin authorization, audition CRUD, multipart application
submission with three media files, duplicate prevention, private media access control, status
updates with history and notifications, homepage/page/settings editing, artist creation, contact
submission and logout.
