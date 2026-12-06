/**
 * Storage-startup regression check.
 *
 * Reproduces the condition that produced the HTTP 503: DATABASE_URL is set but
 * the Postgres connection cannot be established. The server must stay up, fall
 * back to the embedded database, report itself as degraded, and never print the
 * connection string or password.
 *
 *   node scripts/db-check.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4700;
const DATA_DIR = path.join(os.tmpdir(), `kg-dbcheck-${Date.now()}`);
const BAD_URL = 'postgresql://probe_user:supersecretpw@127.0.0.1:59999/kg_check';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ` — ${detail}`}`);
  if (!ok) failures += 1;
};

const child = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, DATABASE_URL: BAD_URL, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let logs = '';
child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
child.stderr.on('data', (chunk) => { logs += chunk.toString(); });

async function waitForHealth(timeoutMs = 60000) {
  const started = Date.now();
  const deadline = started + timeoutMs;
  let first = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) return { health: null, firstMs: null, firstReady: null };
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (res.ok) {
        const json = await res.json();
        if (!first) first = { json, ms: Date.now() - started };
        if (json.ready === true) {
          return { health: json, firstMs: first.ms, firstReady: first.json.ready };
        }
      }
    } catch {
      // Server not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { health: first?.json ?? null, firstMs: first?.ms ?? null, firstReady: first?.json?.ready ?? null };
}

try {
  const { health, firstMs, firstReady } = await waitForHealth();
  check('server starts when the Postgres host is unreachable', Boolean(health),
    child.exitCode !== null ? `process exited with code ${child.exitCode}` : 'no health response before timeout');
  check('binds the port without waiting for the database', firstMs !== null && firstMs < 5000,
    `first health response after ${firstMs}ms`);
  check('reports itself as not ready while the database is still connecting', firstReady === false,
    `first response reported ready=${firstReady}`);

  if (health) {
    check('health endpoint answers', health.ok === true);
    check('serves from the embedded database instead of crashing', health.database === 'embedded',
      `database=${health.database}`);
    check('reports degraded storage', health.degraded === true, `degraded=${health.degraded}`);
    check('does not claim durable storage', health.persistentDatabase === false,
      `persistentDatabase=${health.persistentDatabase}`);
  }

  check('pg driver resolves (no ERR_MODULE_NOT_FOUND)', !logs.includes('ERR_MODULE_NOT_FOUND'),
    'the pg module failed to import');
  check('connection failure is logged', logs.includes('Postgres attempt'), 'no attempt was logged');
  check('password never reaches the logs', !logs.includes('supersecretpw'), 'password leaked into logs');
  check('connection string never reaches the logs', !logs.includes(BAD_URL), 'connection string leaked into logs');

  const res = await fetch(`http://127.0.0.1:${PORT}/api/auditions`);
  check('public API still serves data', res.status === 200, `status ${res.status}`);
} finally {
  child.kill('SIGTERM');
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

console.log(failures === 0 ? '\nAll storage startup checks passed' : `\n${failures} storage startup check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
