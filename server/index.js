import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { sections as defaultSections } from '../src/questions.js';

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
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (ADMIN_PASSWORD_HASH ? '' : crypto.randomBytes(9).toString('base64url'));
if (!ADMIN_PASSWORD_HASH && !process.env.ADMIN_PASSWORD) {
  console.log(`[compass] ADMIN_PASSWORD is not set. Use this one for this run: ${ADMIN_PASSWORD}`);
}
if (!ADMIN_PASSWORD_HASH) {
  console.log('[compass] ADMIN_PASSWORD_HASH is not set - falling back to the plaintext ADMIN_PASSWORD.');
}
if (!process.env.SESSION_SECRET) {
  console.log('[compass] SESSION_SECRET is not set. Sessions reset when the server restarts.');
}

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'reports.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

/* Delete reports older than this many days. 0 keeps everything. */
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 0);

/* Optional at-rest encryption key for report contents: 32 bytes as hex or base64. */
const REPORT_KEY = (() => {
  const raw = process.env.REPORT_KEY || '';
  if (!raw) return null;
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  return buf.length === 32 ? buf : null;
})();
if (process.env.REPORT_KEY && !REPORT_KEY) {
  console.error('[compass] REPORT_KEY must be 32 bytes (64 hex chars or base64). Encryption stays off.');
}
if (!REPORT_KEY) {
  console.warn('[compass] REPORT_KEY is not set - report contents are stored unencrypted.');
}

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

/* Envelope encryption for report contents (AES-256-GCM). Values that are not
   sealed envelopes pass through, so plaintext rows stay readable. */

function seal(value) {
  if (!REPORT_KEY) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', REPORT_KEY, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return {
    enc: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64')
  };
}

function open(value) {
  if (!value || typeof value !== 'object' || value.enc !== 1) return value;
  if (!REPORT_KEY) throw new Error('REPORT_KEY is required to read encrypted reports');
  const decipher = crypto.createDecipheriv('aes-256-gcm', REPORT_KEY, Buffer.from(value.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  const text = Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8');
  return JSON.parse(text);
}

/* Storage API - Postgres in production, JSON file locally. */

async function insertReport(report) {
  const row = { ...report, meta: seal(report.meta), answers: seal(report.answers) };
  if (pool) {
    await pool.query(
      'insert into reports (id, submitted_at, meta, answers, answers_count) values ($1, $2, $3, $4, $5)',
      [
        row.id,
        row.submittedAt,
        JSON.stringify(row.meta),
        JSON.stringify(row.answers),
        report.answers.length
      ]
    );
    return;
  }
  const reports = loadReports();
  reports.unshift(row);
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
      meta: open(r.meta),
      count: r.answers_count
    }));
  }
  return loadReports().map(r => ({ id: r.id, submittedAt: r.submittedAt, meta: open(r.meta), count: r.answers_count || (Array.isArray(r.answers) ? r.answers.length : 0) }));
}

async function findReport(id) {
  if (pool) {
    const { rows } = await pool.query('select * from reports where id::text = $1', [id]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      submittedAt: new Date(r.submitted_at).toISOString(),
      meta: open(r.meta),
      answers: open(r.answers)
    };
  }
  const r = loadReports().find(x => x.id === id);
  return r ? { ...r, meta: open(r.meta), answers: open(r.answers) } : null;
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
      meta: open(r.meta),
      answers: open(r.answers)
    }));
  }
  return loadReports().map(r => ({ ...r, meta: open(r.meta), answers: open(r.answers) }));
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

async function deleteAllReports() {
  if (pool) {
    const result = await pool.query('delete from reports');
    return result.rowCount;
  }
  const count = loadReports().length;
  saveReports([]);
  return count;
}

/* Key/value settings - Postgres in production, JSON file locally. */

function loadSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

async function getSetting(key) {
  if (pool) {
    const { rows } = await pool.query('select value from settings where key = $1', [key]);
    return rows.length ? rows[0].value : null;
  }
  return loadSettings()[key] ?? null;
}

async function setSetting(key, value) {
  if (pool) {
    await pool.query(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, value]
    );
    return;
  }
  const settings = loadSettings();
  settings[key] = value;
  saveSettings(settings);
}

async function deleteSetting(key) {
  if (pool) {
    await pool.query('delete from settings where key = $1', [key]);
    return;
  }
  const settings = loadSettings();
  delete settings[key];
  saveSettings(settings);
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

/* Prefer a scrypt hash (ADMIN_PASSWORD_HASH); fall back to the plaintext env var. */
function verifyPassword(input) {
  if (ADMIN_PASSWORD_HASH) {
    const [scheme, saltB64, hashB64] = ADMIN_PASSWORD_HASH.split('$');
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(input, Buffer.from(saltB64, 'base64'), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  return safeEqual(input, ADMIN_PASSWORD);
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
  if (!safeEqual(username || '', ADMIN_USER) || !verifyPassword(password || '')) {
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

app.delete('/api/reports', requireAuth, async (req, res) => {
  try {
    res.json({ removed: await deleteAllReports() });
  } catch (err) {
    console.error('[compass] could not delete reports:', err.message);
    res.status(500).json({ error: 'Could not delete the reports.' });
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

/* ---------- Questionnaire + configuration ---------- */

/* Keep only the known fields, cap lengths, and drop malformed entries. */
function sanitizeSections(input) {
  if (!Array.isArray(input) || !input.length || input.length > 30) return null;
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const seen = new Set();
  const sections = input.map(s => {
    if (!s || typeof s !== 'object') return null;
    const questions = (Array.isArray(s.questions) ? s.questions.slice(0, 40) : []).map(q => {
      if (!q || typeof q !== 'object') return null;
      const id = text(q.id, 20);
      const item = {
        id,
        num: text(q.num, 10),
        type: ['long', 'text', 'multi', 'single'].includes(q.type) ? q.type : 'long',
        text: text(q.text, 400),
        placeholder: text(q.placeholder, 200)
      };
      if (q.rows) item.rows = Math.min(Math.max(Number(q.rows) || 2, 1), 10);
      if (Array.isArray(q.options)) {
        item.options = q.options.slice(0, 24).map(o => text(o, 120)).filter(Boolean);
      }
      if (q.other) item.other = true;
      if (!id || !item.text || seen.has(id)) return null;
      seen.add(id);
      return item;
    }).filter(Boolean);
    const section = { num: text(s.num, 10), title: text(s.title, 120), sub: text(s.sub, 240), questions };
    return section.title && questions.length ? section : null;
  }).filter(Boolean);
  return sections.length ? sections : null;
}

app.get('/api/questions', async (req, res) => {
  try {
    const stored = await getSetting('questions');
    const parsed = stored ? JSON.parse(stored) : null;
    res.json(Array.isArray(parsed) && parsed.length ? parsed : defaultSections);
  } catch {
    res.json(defaultSections);
  }
});

app.put('/api/questions', requireAuth, async (req, res) => {
  const clean = sanitizeSections(req.body);
  if (!clean) return res.status(400).json({ error: 'Could not read the questionnaire.' });
  try {
    await setSetting('questions', JSON.stringify(clean));
    res.json(clean);
  } catch (err) {
    console.error('[compass] could not save the questionnaire:', err.message);
    res.status(500).json({ error: 'Could not save the questionnaire.' });
  }
});

app.delete('/api/questions', requireAuth, async (req, res) => {
  try {
    await deleteSetting('questions');
    res.json(defaultSections);
  } catch (err) {
    console.error('[compass] could not reset the questionnaire:', err.message);
    res.status(500).json({ error: 'Could not reset the questionnaire.' });
  }
});

app.get('/api/config', requireAuth, async (req, res) => {
  let questionsCustomized = false;
  try {
    questionsCustomized = Boolean(await getSetting('questions'));
  } catch { /* storage hiccup - report the default */ }
  res.json({
    storage: pool ? 'postgres' : 'file',
    encryption: Boolean(REPORT_KEY),
    retentionDays: RETENTION_DAYS,
    questionsCustomized
  });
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
