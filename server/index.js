import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/* Load a local .env when present. On Render the env vars are set directly. */
try {
  process.loadEnvFile();
} catch {
  /* no .env file - fine */
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const PORT = process.env.PORT || 3001;
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_USER = process.env.ADMIN_USER || 'developer';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
if (!process.env.ADMIN_PASSWORD) {
  console.log(`[compass] ADMIN_PASSWORD is not set. Use this one for this run: ${ADMIN_PASSWORD}`);
}
if (!process.env.SESSION_SECRET) {
  console.log('[compass] SESSION_SECRET is not set. Sessions reset when the server restarts.');
}

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'reports.json');

/* Delete reports older than this many days. 0 keeps everything. */
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 0);

const DATABASE_URL = process.env.DATABASE_URL;
const useSsl = process.env.DATABASE_SSL !== 'false';
const pool = DATABASE_URL
  ? new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 10000
    })
  : null;

/* Local JSON fallback, used only in development when Postgres is not configured. */

function loadReports() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveReports(reports) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(reports, null, 2));
}

/* Storage API - Postgres in production, JSON file locally. */

async function insertReport(report) {
  if (pool) {
    await pool.query(
      'insert into reports (id, submitted_at, meta, answers, answers_count) values ($1, $2, $3, $4, $5)',
      [
        report.id,
        report.submittedAt,
        JSON.stringify(report.meta),
        JSON.stringify(report.answers),
        report.answers.length
      ]
    );
    return;
  }
  const reports = loadReports();
  reports.unshift(report);
  saveReports(reports);
}

async function listReports() {
  if (pool) {
    const { rows } = await pool.query(
      'select id, submitted_at, meta, answers_count from reports order by submitted_at desc'
    );
    return rows.map(r => ({
      id: r.id,
      submittedAt: new Date(r.submitted_at).toISOString(),
      meta: r.meta,
      count: r.answers_count
    }));
  }
  return loadReports().map(r => ({ id: r.id, submittedAt: r.submittedAt, meta: r.meta, count: r.answers.length }));
}

async function findReport(id) {
  if (pool) {
    const { rows } = await pool.query('select * from reports where id::text = $1', [id]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      submittedAt: new Date(r.submitted_at).toISOString(),
      meta: r.meta,
      answers: r.answers
    };
  }
  return loadReports().find(r => r.id === id) || null;
}

async function deleteReport(id) {
  if (pool) {
    const result = await pool.query('delete from reports where id::text = $1', [id]);
    return result.rowCount > 0;
  }
  const reports = loadReports();
  const next = reports.filter(r => r.id !== id);
  if (next.length === reports.length) return false;
  saveReports(next);
  return true;
}

async function allReports() {
  if (pool) {
    const { rows } = await pool.query('select * from reports order by submitted_at desc');
    return rows.map(r => ({
      id: r.id,
      submittedAt: new Date(r.submitted_at).toISOString(),
      meta: r.meta,
      answers: r.answers
    }));
  }
  return loadReports();
}

async function pruneReports() {
  if (!RETENTION_DAYS) return;
  if (pool) {
    await pool.query(
      "delete from reports where submitted_at < now() - ($1 || ' days')::interval",
      [RETENTION_DAYS]
    );
    return;
  }
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  saveReports(loadReports().filter(r => new Date(r.submittedAt).getTime() >= cutoff));
}

/* Create the reports table on boot when a database is configured.
   Safe to run repeatedly - the schema is idempotent. */
async function ensureSchema() {
  if (!pool) return;
  try {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
    await pool.query(sql);
    console.log('[compass] database schema ready');
  } catch (err) {
    console.error('[compass] could not prepare the database schema:', err.message);
  }
}

/* ---------- Auth: HMAC-signed session cookie ---------- */

function createToken() {
  const payload = Buffer.from(JSON.stringify({
    u: ADMIN_USER,
    exp: Date.now() + 8 * 60 * 60 * 1000
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > Date.now();
  } catch {
    return false;
  }
}

function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}

function isAuthed(req) {
  return verifyToken(getCookie(req, 'compass_session'));
}

function requireAuth(req, res, next) {
  if (!isAuthed(req)) return res.status(401).json({ error: 'Please sign in.' });
  next();
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `compass_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800${secure}`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'compass_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/* ---------- Login rate limit ---------- */

const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function blockedFor(ip) {
  const rec = attempts.get(ip);
  return rec && rec.blockedUntil > Date.now() ? rec.blockedUntil - Date.now() : 0;
}

function recordFailure(ip) {
  const now = Date.now();
  let rec = attempts.get(ip);
  if (!rec || now > rec.resetAt) rec = { count: 0, resetAt: now + WINDOW, blockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.blockedUntil = now + WINDOW;
    rec.count = 0;
  }
  attempts.set(ip, rec);
}

/* ---------- Auth routes ---------- */

app.post('/api/login', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (blockedFor(ip)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  const { username, password } = req.body || {};
  if (!safeEqual(username || '', ADMIN_USER) || !safeEqual(password || '', ADMIN_PASSWORD)) {
    recordFailure(ip);
    return res.status(401).json({ error: 'Wrong username or password.' });
  }
  attempts.delete(ip);
  setSessionCookie(res, createToken());
  res.json({ authed: true, user: ADMIN_USER });
});

app.post('/api/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ authed: false });
});

app.get('/api/me', (req, res) => {
  const authed = isAuthed(req);
  res.json({ authed, user: authed ? ADMIN_USER : null });
});

/* ---------- Reports ---------- */

const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

function sanitizeMeta(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  return {
    name: str(m.name, 200),
    date: str(m.date, 40),
    org: str(m.org, 200),
    contact: str(m.contact, 200)
  };
}

function sanitizeAnswers(answers) {
  if (!Array.isArray(answers)) return [];
  return answers
    .slice(0, 60)
    .map(a => ({
      q: str(a && a.q, 300),
      a: Array.isArray(a && a.a) ? a.a.slice(0, 30).map(v => str(v, 2000)).filter(Boolean) : []
    }))
    .filter(a => a.q && a.a.length);
}

app.post('/api/reports', async (req, res) => {
  const body = req.body || {};
  const report = {
    id: crypto.randomUUID(),
    submittedAt: new Date().toISOString(),
    meta: sanitizeMeta(body.meta),
    answers: sanitizeAnswers(body.answers)
  };
  if (!report.answers.length) {
    return res.status(400).json({ error: 'The brief is empty.' });
  }
  try {
    await insertReport(report);
    await pruneReports().catch(() => {});
    res.status(201).json({ id: report.id });
  } catch (err) {
    console.error('[compass] could not save report:', err.message);
    res.status(500).json({ error: 'Could not save the brief. Please try again.' });
  }
});

app.get('/api/reports', requireAuth, async (req, res) => {
  try {
    res.json(await listReports());
  } catch (err) {
    console.error('[compass] could not load reports:', err.message);
    res.status(500).json({ error: 'Could not load reports.' });
  }
});

/* Must stay above /api/reports/:id so "export" is not read as an id. */
app.get('/api/reports/export', requireAuth, async (req, res) => {
  try {
    res.setHeader('Content-Disposition', 'attachment; filename="compass-reports.json"');
    res.json(await allReports());
  } catch (err) {
    console.error('[compass] could not export reports:', err.message);
    res.status(500).json({ error: 'Could not export reports.' });
  }
});

function toMarkdown(r) {
  const m = r.meta || {};
  const lines = [
    '# Compass - Client Brief',
    '',
    `- **Submitted:** ${r.submittedAt}`,
    `- **Report ID:** ${r.id}`
  ];
  if (m.name) lines.push(`- **Name:** ${m.name}`);
  if (m.org) lines.push(`- **Business / organization:** ${m.org}`);
  if (m.contact) lines.push(`- **Email / phone:** ${m.contact}`);
  if (m.date) lines.push(`- **Date:** ${m.date}`);
  lines.push('');
  for (const item of r.answers) {
    lines.push(`## ${item.q}`, '');
    for (const a of item.a) lines.push(`- ${a}`);
    lines.push('');
  }
  return lines.join('\n');
}

app.get('/api/reports/:id/download', requireAuth, async (req, res) => {
  let report;
  try {
    report = await findReport(req.params.id);
  } catch (err) {
    console.error('[compass] could not load report:', err.message);
    return res.status(500).json({ error: 'Could not load the report.' });
  }
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  const format = req.query.format === 'json' ? 'json' : 'md';
  const base = `compass-brief-${report.id.slice(0, 8)}`;
  res.setHeader('Content-Disposition', `attachment; filename="${base}.${format}"`);
  if (format === 'json') {
    res.type('application/json').send(JSON.stringify(report, null, 2));
  } else {
    res.type('text/markdown; charset=utf-8').send(toMarkdown(report));
  }
});

app.get('/api/reports/:id', requireAuth, async (req, res) => {
  try {
    const report = await findReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    res.json(report);
  } catch (err) {
    console.error('[compass] could not load report:', err.message);
    res.status(500).json({ error: 'Could not load the report.' });
  }
});

app.delete('/api/reports/:id', requireAuth, async (req, res) => {
  try {
    res.json({ removed: await deleteReport(req.params.id) });
  } catch (err) {
    console.error('[compass] could not delete report:', err.message);
    res.status(500).json({ error: 'Could not delete the report.' });
  }
});

/* ---------- Static client (production build) ---------- */

const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[compass] listening on http://localhost:${PORT}`);
  console.log(`[compass] storage: ${pool ? 'Postgres' : 'local JSON (development fallback)'}`);
});
ensureSchema();
