import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-test-'));

let child;
let cookie = '';
let reportId = '';

before(async () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.ADMIN_PASSWORD_HASH;
  Object.assign(env, {
    PORT: String(PORT),
    DATA_DIR,
    ADMIN_USER: 'developer',
    ADMIN_PASSWORD: 'test-pass',
    SESSION_SECRET: 'test-secret',
    REPORT_KEY: '11'.repeat(32)
  });
  /* cwd is the temp dir so the repo's .env is not loaded. */
  child = spawn(process.execPath, [path.join(__dirname, 'index.js')], {
    env,
    cwd: DATA_DIR,
    stdio: 'ignore'
  });
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(BASE + '/api/me');
      return;
    } catch {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  throw new Error('server did not start');
});

after(async () => {
  if (child) {
    child.kill();
    await new Promise(r => child.once('exit', r));
  }
  fs.rmSync(DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const json = body => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

const authed = (url, opts = {}) =>
  fetch(url, { ...opts, headers: { ...(opts.headers || {}), cookie } });

test('public form can submit a brief', async () => {
  const res = await fetch(BASE + '/api/reports', json({
    meta: { name: 'Test Client', org: 'Acme', contact: 'client@example.com', phone: '+91 98765 43210', address: '12 MG Road, Bengaluru' },
    answers: [{ q: '01 What would you like to create?', a: ['Web application / dashboard'] }]
  }));
  assert.equal(res.status, 201);
  reportId = (await res.json()).id;
  assert.match(reportId, /^[0-9a-f-]{36}$/);
});

test('empty brief is rejected', async () => {
  const res = await fetch(BASE + '/api/reports', json({ meta: {}, answers: [] }));
  assert.equal(res.status, 400);
});

test('reports are not readable without login', async () => {
  assert.equal((await fetch(BASE + '/api/reports')).status, 401);
  assert.equal((await fetch(`${BASE}/api/reports/${reportId}`)).status, 401);
  assert.equal((await fetch(`${BASE}/api/reports/${reportId}/download?format=md`)).status, 401);
});

test('wrong password is rejected', async () => {
  const res = await fetch(BASE + '/api/login', json({ username: 'developer', password: 'wrong' }));
  assert.equal(res.status, 401);
});

test('developer can log in', async () => {
  const res = await fetch(BASE + '/api/login', json({ username: 'developer', password: 'test-pass' }));
  assert.equal(res.status, 200);
  cookie = res.headers.get('set-cookie').split(';')[0];
  assert.match(cookie, /^compass_session=/);
});

test('reports are listed with decrypted meta', async () => {
  const res = await authed(BASE + '/api/reports');
  assert.equal(res.status, 200);
  const list = await res.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].meta.name, 'Test Client');
});

test('report contents are sealed in storage', async () => {
  const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'reports.json'), 'utf8'));
  assert.equal(raw[0].meta.enc, 1);
  assert.equal(raw[0].answers.enc, 1);
  assert.ok(!JSON.stringify(raw).includes('Test Client'));
});

test('detail and download are decrypted for the developer', async () => {
  const detail = await (await authed(`${BASE}/api/reports/${reportId}`)).json();
  assert.equal(detail.meta.name, 'Test Client');
  assert.equal(detail.meta.phone, '+91 98765 43210');
  assert.equal(detail.meta.address, '12 MG Road, Bengaluru');
  assert.equal(detail.answers.length, 1);

  const md = await authed(`${BASE}/api/reports/${reportId}/download?format=md`);
  assert.equal(md.status, 200);
  assert.ok((await md.text()).includes('01 What would you like to create?'));

  const all = await authed(BASE + '/api/reports/export');
  assert.equal(all.status, 200);
  assert.equal((await all.json()).length, 1);
});

test('developer can update report status and sealed notes', async () => {
  const unauthed = await fetch(`${BASE}/api/reports/${reportId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'reviewed' })
  });
  assert.equal(unauthed.status, 401);

  const bad = await authed(`${BASE}/api/reports/${reportId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'bogus' })
  });
  assert.equal(bad.status, 400);

  const patch = await authed(`${BASE}/api/reports/${reportId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'proposal_sent', notes: 'Follow up on Friday' })
  });
  assert.equal(patch.status, 200);
  const updated = await patch.json();
  assert.equal(updated.status, 'proposal_sent');
  assert.equal(updated.notes, 'Follow up on Friday');

  const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'reports.json'), 'utf8'));
  assert.equal(raw[0].notes.enc, 1);
  assert.ok(!JSON.stringify(raw).includes('Follow up on Friday'));

  const csvRes = await authed(BASE + '/api/reports/export?format=csv');
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Test Client'));
  assert.ok(csvText.includes('proposal_sent'));
  assert.ok(csvText.includes('Follow up on Friday'));
});

test('developer can delete a report', async () => {
  const res = await authed(`${BASE}/api/reports/${reportId}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).removed, true);
  const list = await (await authed(BASE + '/api/reports')).json();
  assert.equal(list.length, 0);
});

test('developer can delete all reports', async () => {
  for (const name of ['A', 'B']) {
    const res = await fetch(BASE + '/api/reports', json({ meta: { name }, answers: [{ q: 'Q', a: ['x'] }] }));
    assert.equal(res.status, 201);
  }
  const res = await authed(BASE + '/api/reports', { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).removed, 2);
  assert.equal((await (await authed(BASE + '/api/reports')).json()).length, 0);
});

test('the questionnaire is public and starts with the defaults', async () => {
  const res = await fetch(BASE + '/api/questions');
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data) && data.length > 0);
  assert.ok(data[0].questions.length > 0);
});

test('only the developer can change the questionnaire', async () => {
  const res = await fetch(BASE + '/api/questions', { ...json([]), method: 'PUT' });
  assert.equal(res.status, 401);
});

test('the developer can edit and reset the questionnaire', async () => {
  const original = await (await fetch(BASE + '/api/questions')).json();
  const edited = JSON.parse(JSON.stringify(original));
  edited[0].title = 'Renamed section';
  edited[0].questions[0].text = 'Renamed question';

  const put = await authed(BASE + '/api/questions', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(edited)
  });
  assert.equal(put.status, 200);

  const saved = await (await fetch(BASE + '/api/questions')).json();
  assert.equal(saved[0].title, 'Renamed section');
  assert.equal(saved[0].questions[0].text, 'Renamed question');

  const reset = await authed(BASE + '/api/questions', { method: 'DELETE' });
  assert.equal(reset.status, 200);
  const back = await (await fetch(BASE + '/api/questions')).json();
  assert.equal(back[0].title, original[0].title);
});

test('the configuration summary is developer-only', async () => {
  assert.equal((await fetch(BASE + '/api/config')).status, 401);
  const res = await authed(BASE + '/api/config');
  assert.equal(res.status, 200);
  const cfg = await res.json();
  assert.equal(cfg.storage, 'file');
  assert.equal(cfg.encryption, true);
});
