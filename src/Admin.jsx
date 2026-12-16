import { useEffect, useState } from 'react';

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'proposal_sent', label: 'Proposal sent' },
  { value: 'archived', label: 'Archived' }
];

function statusLabel(value) {
  return (STATUS_OPTIONS.find(o => o.value === value) || STATUS_OPTIONS[0]).label;
}

function reportToMarkdown(r) {
  const m = r.meta || {};
  const lines = [
    '# Compass - Client Brief',
    '',
    `- **Submitted:** ${r.submittedAt}`,
    `- **Report ID:** ${r.id}`,
    `- **Status:** ${statusLabel(r.status)}`
  ];
  if (m.name) lines.push(`- **Name:** ${m.name}`);
  if (m.org) lines.push(`- **Business / organization:** ${m.org}`);
  if (m.contact) lines.push(`- **Email:** ${m.contact}`);
  if (m.phone) lines.push(`- **Contact number:** ${m.phone}`);
  if (m.address) lines.push(`- **Address:** ${m.address}`);
  if (m.date) lines.push(`- **Date:** ${m.date}`);
  if (r.notes) lines.push('', '## Developer Notes', '', r.notes);
  lines.push('');
  for (const item of r.answers || []) {
    lines.push(`## ${item.q}`, '');
    for (const a of item.a || []) lines.push(`- ${a}`);
    lines.push('');
  }
  return lines.join('\n');
}

function makeId(prefix) {
  return `${prefix}${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;
}

function moveItem(arr, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= arr.length) return arr;
  const next = [...arr];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

function matchesSearch(report, needle) {
  if (!needle) return true;
  const m = report.meta || {};
  const answerText = Array.isArray(report.answers)
    ? report.answers.map(item => `${item.q || ''} ${(item.a || []).join(' ')}`).join(' ')
    : '';
  const haystack = `${report.id || ''} ${m.name || ''} ${m.org || ''} ${m.contact || ''} ${m.phone || ''} ${m.address || ''} ${report.notes || ''} ${answerText}`.toLowerCase();
  return haystack.includes(needle);
}

export default function Admin({ onQuestionsChange }) {
  const [me, setMe] = useState(null);
  const [reports, setReports] = useState([]);
  const [screen, setScreen] = useState('list'); // list | detail | settings | questions
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [range, setRange] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [detailView, setDetailView] = useState('formatted');
  const [notesDraft, setNotesDraft] = useState('');
  const [notesStatus, setNotesStatus] = useState('');
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSecs, setRefreshSecs] = useState(() => {
    try { return Number(localStorage.getItem('compass-refresh')) || 0; } catch { return 0; }
  });
  const [config, setConfig] = useState(null);
  const [questionSections, setQuestionSections] = useState(null);
  const [questionsStatus, setQuestionsStatus] = useState('');
  const [questionsDirty, setQuestionsDirty] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function loadReports() {
    setRefreshing(true);
    try {
      const res = await fetch('/api/reports');
      if (res.ok) setReports(await res.json());
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/me');
      const data = await res.json();
      setMe(data);
      if (data.authed) loadReports();
    })();
  }, []);

  useEffect(() => {
    if (!refreshSecs || !me || !me.authed) return;
    const timer = setInterval(loadReports, refreshSecs * 1000);
    return () => clearInterval(timer);
  }, [refreshSecs, me]);

  function changeRefresh(secs) {
    setRefreshSecs(secs);
    try { localStorage.setItem('compass-refresh', String(secs)); } catch { /* storage may be blocked */ }
  }

  /* Load the configuration summary and the questionnaire when those screens open. */
  useEffect(() => {
    if (!me || !me.authed) return;
    if (screen === 'settings') {
      fetch('/api/config')
        .then(res => (res.ok ? res.json() : null))
        .then(data => { if (data) setConfig(data); })
        .catch(() => { /* leave the previous summary */ });
    }
    if (screen === 'questions') {
      setQuestionSections(null);
      setQuestionsStatus('');
      setQuestionsDirty(false);
      fetch('/api/questions')
        .then(res => (res.ok ? res.json() : null))
        .then(data => { if (Array.isArray(data)) setQuestionSections(data); })
        .catch(() => setQuestionsStatus('Could not load the questionnaire.'));
    }
  }, [screen, me]);

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not sign in.');
      offerToSaveCredentials();
      setMe({ authed: true, user: data.user });
      loadReports();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  /* Ask the browser's password manager to save this login. */
  function offerToSaveCredentials() {
    try {
      if (window.PasswordCredential && navigator.credentials) {
        navigator.credentials
          .store(new PasswordCredential({ id: username, name: username, password }))
          .catch(() => { /* the browser declined */ });
      }
    } catch { /* unsupported */ }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    setMe({ authed: false, user: null });
    setPassword('');
    setReports([]);
    setSelected(null);
    setScreen('list');
  }

  async function openReport(id) {
    const res = await fetch(`/api/reports/${id}`);
    if (res.ok) {
      const data = await res.json();
      setSelected(data);
      setNotesDraft(data.notes || '');
      setNotesStatus('');
      setCopiedMd(false);
      setDetailView('formatted');
      setScreen('detail');
    }
  }

  async function patchReport(id, patch) {
    setSavingWorkflow(true);
    try {
      const res = await fetch(`/api/reports/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not update report.');
      }
      const updated = await res.json();
      setSelected(prev => (prev && prev.id === id ? { ...prev, status: updated.status, notes: updated.notes } : prev));
      setReports(prev => prev.map(r => (r.id === id ? { ...r, status: updated.status, notes: updated.notes } : r)));
      return updated;
    } finally {
      setSavingWorkflow(false);
    }
  }

  async function changeStatus(status) {
    if (!selected) return;
    try {
      await patchReport(selected.id, { status });
    } catch (err) {
      setNotesStatus(err.message);
    }
  }

  async function saveNotes() {
    if (!selected) return;
    setNotesStatus('Saving...');
    try {
      await patchReport(selected.id, { notes: notesDraft });
      setNotesStatus('Notes saved.');
    } catch (err) {
      setNotesStatus(err.message || 'Could not save notes.');
    }
  }

  async function copyMarkdown() {
    if (!selected || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(reportToMarkdown(selected));
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      setNotesStatus('Could not copy to clipboard.');
    }
  }

  async function removeReport(id) {
    if (!window.confirm('Delete this brief? This cannot be undone.')) return;
    await fetch(`/api/reports/${id}`, { method: 'DELETE' });
    if (selected && selected.id === id) {
      setSelected(null);
      setScreen('list');
    }
    loadReports();
  }

  async function removeAll() {
    const typed = window.prompt('This permanently deletes every report. Type DELETE to confirm.');
    if (typed !== 'DELETE') return;
    await fetch('/api/reports', { method: 'DELETE' });
    setSelected(null);
    setScreen('list');
    loadReports();
  }

  function updateSections(updater) {
    setQuestionSections(prev => updater(prev));
    setQuestionsDirty(true);
    setQuestionsStatus('');
  }

  function editSection(si, field, value) {
    updateSections(prev => prev.map((s, i) => (i === si ? { ...s, [field]: value } : s)));
  }

  function addSection() {
    updateSections(prev => {
      const secNum = String(prev.length + 1).padStart(2, '0');
      const totalQ = prev.reduce((n, s) => n + s.questions.length, 0);
      const qNum = String(totalQ + 1).padStart(2, '0');
      return [
        ...prev,
        {
          num: secNum,
          title: 'New Section',
          sub: '',
          questions: [
            { id: makeId('q'), num: qNum, type: 'long', text: 'New question', placeholder: '' }
          ]
        }
      ];
    });
  }

  function removeSection(si) {
    updateSections(prev => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== si)));
  }

  function moveSection(si, delta) {
    updateSections(prev => moveItem(prev, si, delta));
  }

  function editQuestion(si, qi, field, value) {
    updateSections(prev => prev.map((s, i) => (i !== si ? s : {
      ...s,
      questions: s.questions.map((q, j) => {
        if (j !== qi) return q;
        const next = { ...q, [field]: value };
        if (field === 'type' && (value === 'single' || value === 'multi') && (!Array.isArray(next.options) || !next.options.length)) {
          next.options = ['Option 1', 'Option 2'];
        }
        return next;
      })
    })));
  }

  function addQuestion(si) {
    updateSections(prev => {
      const totalQ = prev.reduce((n, s) => n + s.questions.length, 0);
      const qNum = String(totalQ + 1).padStart(2, '0');
      return prev.map((s, i) => (i !== si ? s : {
        ...s,
        questions: [
          ...s.questions,
          { id: makeId('q'), num: qNum, type: 'long', text: 'New question', placeholder: '' }
        ]
      }));
    });
  }

  function removeQuestion(si, qi) {
    updateSections(prev => prev.map((s, i) => {
      if (i !== si || s.questions.length <= 1) return s;
      return { ...s, questions: s.questions.filter((_, j) => j !== qi) };
    }));
  }

  function moveQuestion(si, qi, delta) {
    updateSections(prev => prev.map((s, i) => (i !== si ? s : {
      ...s,
      questions: moveItem(s.questions, qi, delta)
    })));
  }

  function renumberAll() {
    updateSections(prev => {
      let qCounter = 1;
      return prev.map((s, si) => ({
        ...s,
        num: String(si + 1).padStart(2, '0'),
        questions: s.questions.map(q => ({
          ...q,
          num: String(qCounter++).padStart(2, '0')
        }))
      }));
    });
  }

  async function saveQuestions() {
    setQuestionsStatus('Saving...');
    const cleaned = questionSections.map(s => ({
      ...s,
      questions: s.questions.map(q => {
        const isChoice = q.type === 'single' || q.type === 'multi';
        const item = { ...q };
        if (isChoice) {
          item.options = (q.options || []).map(o => o.trim()).filter(Boolean);
          if (!item.options.length) item.options = ['Option 1'];
        } else {
          delete item.options;
          delete item.other;
        }
        return item;
      })
    }));

    try {
      const res = await fetch('/api/questions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleaned)
      });
      if (!res.ok) throw new Error();
      const saved = await res.json();
      setQuestionSections(saved);
      setQuestionsDirty(false);
      setQuestionsStatus('Saved. The brief now uses these questions.');
      onQuestionsChange?.(saved);
    } catch {
      setQuestionsStatus('Could not save the questionnaire.');
    }
  }

  async function resetQuestions() {
    if (!window.confirm('Reset the questionnaire to the original questions?')) return;
    setQuestionsStatus('');
    try {
      const res = await fetch('/api/questions', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      const reset = await res.json();
      setQuestionSections(reset);
      setQuestionsDirty(false);
      setQuestionsStatus('Reset to the original questions.');
      onQuestionsChange?.(reset);
    } catch {
      setQuestionsStatus('Could not reset the questionnaire.');
    }
  }

  if (!me) return <p className="admin-loading">Loading...</p>;

  if (!me.authed) {
    return (
      <div className="admin">
        <div className="login-grid">
          <div className="login-panel">
            <p className="done-kicker">Developer access</p>
            <h2 className="login-title">Sign in</h2>
            <p className="login-hint">Submitted briefs are only visible to the developer.</p>
            <form className="login-form" onSubmit={login}>
              <label>
                Username
                <input
                  type="text"
                  value={username}
                  autoComplete="username"
                  autoFocus
                  onChange={e => setUsername(e.target.value)}
                  required
                />
              </label>
              <label>
                Password
                <span className="password-wrap">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    autoComplete="current-password"
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShow(v => !v)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? 'Hide' : 'Show'}
                  </button>
                </span>
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="btn" type="submit" disabled={busy}>
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>

          <div className="login-art" aria-hidden="true">
            <svg className="login-dial" viewBox="0 0 200 200" focusable="false">
              <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
              <circle cx="100" cy="100" r="70" fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="1" />
              <g stroke="currentColor" strokeOpacity=".3" strokeWidth="2">
                <line x1="100" y1="8" x2="100" y2="22" />
                <line x1="100" y1="178" x2="100" y2="192" />
                <line x1="8" y1="100" x2="22" y2="100" />
                <line x1="178" y1="100" x2="192" y2="100" />
              </g>
              <g className="login-needle">
                <polygon className="needle-north" points="100,34 112,100 100,90 88,100" />
                <polygon points="100,166 88,100 100,110 112,100" fill="currentColor" opacity=".35" />
              </g>
              <circle cx="100" cy="100" r="7" fill="currentColor" />
            </svg>
            <p className="login-art-text">Reports stay with the developer.</p>
          </div>
        </div>
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const cutoff = range === 'all' ? 0 : Date.now() - Number(range) * 24 * 60 * 60 * 1000;
  const visible = reports
    .filter(r => matchesSearch(r, needle))
    .filter(r => statusFilter === 'all' || (r.status || 'new') === statusFilter)
    .filter(r => cutoff === 0 || new Date(r.submittedAt).getTime() >= cutoff)
    .sort((a, b) => {
      if (sort === 'oldest') return new Date(a.submittedAt) - new Date(b.submittedAt);
      if (sort === 'name') return (a.meta.name || '').localeCompare(b.meta.name || '');
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });
  const totalQuestionsCount = questionSections
    ? questionSections.reduce((n, s) => n + s.questions.length, 0)
    : 0;
  const weekCount = reports.filter(r => new Date(r.submittedAt).getTime() >= Date.now() - 7 * 864e5).length;
  const totalAnswers = reports.reduce((n, r) => n + r.count, 0);

  return (
    <div className="admin">
      <div className="admin-head">
        <div>
          <p className="done-kicker">
            {screen === 'list'
              ? 'Developer access'
              : `Developer access / ${screen === 'detail' ? 'Report' : screen === 'questions' ? 'Questionnaire' : 'Settings'}`}
          </p>
          <h2 className="login-title">
            {screen === 'detail' ? 'Report' : screen === 'questions' ? 'Questionnaire' : screen === 'settings' ? 'Settings' : 'Submitted briefs'}
          </h2>
        </div>
        <div className="admin-head-actions">
          {screen === 'list' ? (
            <>
              <button className="btn btn-ghost" type="button" onClick={loadReports} disabled={refreshing}>
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setScreen('settings')}>Settings</button>
              <a className="btn btn-ghost" href="/api/reports/export?format=csv">Export (.csv)</a>
              <a className="btn btn-ghost" href="/api/reports/export">Export (.json)</a>
              <button className="btn btn-ghost" type="button" onClick={logout}>Sign out</button>
            </>
          ) : (
            <button className="btn btn-ghost" type="button" onClick={() => setScreen(screen === 'questions' ? 'settings' : 'list')}>
              Back to {screen === 'questions' ? 'settings' : 'reports'}
            </button>
          )}
        </div>
      </div>

      {screen === 'settings' && (
        <div className="admin-settings admin-settings-page">
          <div className="setting-row">
            <div>
              <p className="setting-title">Auto-refresh</p>
              <p className="setting-sub">Reload the report list on an interval.</p>
            </div>
            <select
              className="line setting-select"
              aria-label="Auto-refresh interval"
              value={refreshSecs}
              onChange={e => changeRefresh(Number(e.target.value))}
            >
              <option value={0}>Off</option>
              <option value={15}>Every 15 seconds</option>
              <option value={30}>Every 30 seconds</option>
              <option value={60}>Every 60 seconds</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <p className="setting-title">Questionnaire</p>
              <p className="setting-sub">Add, remove, reorder, and customize sections, questions, and options.</p>
            </div>
            <button className="btn btn-ghost" type="button" onClick={() => setScreen('questions')}>
              Edit questions
            </button>
          </div>

          {config && (
            <div className="setting-row">
              <div>
                <p className="setting-title">Configuration</p>
                <p className="setting-sub">
                  Storage: {config.storage === 'postgres' ? 'Postgres' : 'Local JSON'}
                  {' · '}Encryption: {config.encryption ? 'on' : 'off'}
                  {' · '}Retention: {config.retentionDays ? `${config.retentionDays} days` : 'keep forever'}
                  {' · '}Questionnaire: {config.questionsCustomized ? 'customized' : 'default'}
                </p>
              </div>
            </div>
          )}

          <div className="setting-danger">
            <div>
              <p className="setting-title">Delete all reports</p>
              <p className="setting-sub">Permanently removes every submitted brief.</p>
            </div>
            <button className="btn btn-ghost btn-danger" type="button" onClick={removeAll}>Delete all</button>
          </div>
        </div>
      )}

      {screen === 'questions' && (
        <>
          {!questionSections ? (
            <p className="admin-empty">{questionsStatus || 'Loading the questionnaire...'}</p>
          ) : (
            <>
              <div className="q-editor-bar">
                <div className="q-editor-summary">
                  {questionSections.length} sections · {totalQuestionsCount} questions
                  {questionsDirty && <span className="q-dirty-dot"> · Unsaved changes</span>}
                </div>
                <div className="q-editor-bar-actions">
                  <button className="btn" type="button" onClick={saveQuestions}>
                    Save changes
                  </button>
                  <button className="btn btn-ghost" type="button" onClick={addSection}>+ Add section</button>
                  <button className="btn btn-ghost" type="button" onClick={renumberAll}>Renumber</button>
                  <button className="btn btn-ghost" type="button" onClick={resetQuestions}>Reset to default</button>
                </div>
              </div>
              {questionsStatus && <p className="admin-settings-note" role="status">{questionsStatus}</p>}

              {questionSections.map((s, si) => (
                <div className="admin-settings" key={si}>
                  <div className="q-section-head">
                    <p className="setting-title">{s.num || String(si + 1).padStart(2, '0')} · {s.title || 'Untitled section'}</p>
                    <div className="q-row-actions">
                      <button className="btn-mini" type="button" onClick={() => moveSection(si, -1)} disabled={si === 0}>Up</button>
                      <button className="btn-mini" type="button" onClick={() => moveSection(si, 1)} disabled={si === questionSections.length - 1}>Down</button>
                      <button className="btn-mini btn-mini-danger" type="button" onClick={() => removeSection(si)} disabled={questionSections.length <= 1}>Remove section</button>
                    </div>
                  </div>

                  <div className="q-section-fields">
                    <label className="admin-field">
                      No.
                      <input className="line" value={s.num} onChange={e => editSection(si, 'num', e.target.value)} />
                    </label>
                    <label className="admin-field">
                      Section title
                      <input className="line" value={s.title} onChange={e => editSection(si, 'title', e.target.value)} />
                    </label>
                    <label className="admin-field">
                      Section intro
                      <input className="line" value={s.sub || ''} onChange={e => editSection(si, 'sub', e.target.value)} />
                    </label>
                  </div>

                  {s.questions.map((q, qi) => {
                    const isChoice = q.type === 'single' || q.type === 'multi';
                    return (
                      <div className="q-edit-block" key={q.id}>
                        <div className="q-edit-top">
                          <label className="admin-field">
                            No.
                            <input className="line" value={q.num} onChange={e => editQuestion(si, qi, 'num', e.target.value)} />
                          </label>
                          <label className="admin-field">
                            Question
                            <input className="line" value={q.text} onChange={e => editQuestion(si, qi, 'text', e.target.value)} />
                          </label>
                          <label className="admin-field">
                            Type
                            <select className="line" value={q.type} onChange={e => editQuestion(si, qi, 'type', e.target.value)}>
                              <option value="long">Long text</option>
                              <option value="text">Short text</option>
                              <option value="single">Single choice</option>
                              <option value="multi">Multiple choice</option>
                            </select>
                          </label>
                          <div className="q-row-actions">
                            <button className="btn-mini" type="button" onClick={() => moveQuestion(si, qi, -1)} disabled={qi === 0}>Up</button>
                            <button className="btn-mini" type="button" onClick={() => moveQuestion(si, qi, 1)} disabled={qi === s.questions.length - 1}>Down</button>
                            <button className="btn-mini btn-mini-danger" type="button" onClick={() => removeQuestion(si, qi)} disabled={s.questions.length <= 1}>Remove</button>
                          </div>
                        </div>

                        <div className="q-edit-extra">
                          {!isChoice ? (
                            <div className="q-edit-extra q-edit-placeholder-row">
                              <label className="admin-field">
                                Placeholder
                                <input className="line" value={q.placeholder || ''} onChange={e => editQuestion(si, qi, 'placeholder', e.target.value)} />
                              </label>
                              {q.type === 'long' && (
                                <label className="admin-field">
                                  Rows
                                  <input
                                    className="line"
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={q.rows || 2}
                                    onChange={e => editQuestion(si, qi, 'rows', Number(e.target.value) || 2)}
                                  />
                                </label>
                              )}
                            </div>
                          ) : (
                            <>
                              <label className="admin-field">
                                Options (one per line)
                                <textarea
                                  rows={Math.min(Math.max((q.options || []).length, 3), 8)}
                                  value={(q.options || []).join('\n')}
                                  onChange={e => editQuestion(si, qi, 'options', e.target.value.split('\n'))}
                                />
                              </label>
                              <label className="q-check-label">
                                <input
                                  type="checkbox"
                                  checked={Boolean(q.other)}
                                  onChange={e => editQuestion(si, qi, 'other', e.target.checked)}
                                />
                                Include &ldquo;Other&rdquo; free-text option
                              </label>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="q-section-foot">
                    <button className="btn btn-ghost" type="button" onClick={() => addQuestion(si)}>+ Add question</button>
                  </div>
                </div>
              ))}
              <div className="admin-settings-actions">
                <button className="btn" type="button" onClick={saveQuestions}>Save changes</button>
                <button className="btn btn-ghost" type="button" onClick={addSection}>+ Add section</button>
                <button className="btn btn-ghost" type="button" onClick={resetQuestions}>Reset to default</button>
              </div>
            </>
          )}
        </>
      )}

      {screen === 'detail' && selected && (
        <div className="report-detail">
          <div className="report-detail-head">
            <div>
              <div className="report-title-row">
                <p className="report-name">{selected.meta.name || 'Unnamed client'}</p>
                <span className={`status-badge status-${selected.status || 'new'}`}>{statusLabel(selected.status)}</span>
              </div>
              <p className="report-sub">
                {selected.meta.org && <span>{selected.meta.org} · </span>}
                {new Date(selected.submittedAt).toLocaleString()}
              </p>
            </div>
            <div className="report-detail-actions">
              <select
                className="status-select"
                aria-label="Brief status"
                value={selected.status || 'new'}
                disabled={savingWorkflow}
                onChange={e => changeStatus(e.target.value)}
              >
                {STATUS_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <div className="report-view-toggle" role="group" aria-label="Detail format">
                <button
                  type="button"
                  className={'view-btn' + (detailView === 'formatted' ? ' is-on' : '')}
                  onClick={() => setDetailView('formatted')}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  className={'view-btn' + (detailView === 'json' ? ' is-on' : '')}
                  onClick={() => setDetailView('json')}
                >
                  JSON
                </button>
              </div>
            </div>
          </div>

          {(selected.meta.contact || selected.meta.phone || selected.meta.address || selected.meta.date) && (
            <div className="report-meta">
              {selected.meta.contact && <p><span>Email</span>{selected.meta.contact}</p>}
              {selected.meta.phone && <p><span>Contact number</span>{selected.meta.phone}</p>}
              {selected.meta.address && <p><span>Address</span>{selected.meta.address}</p>}
              {selected.meta.date && <p><span>Client date</span>{selected.meta.date}</p>}
              <p><span>Report ID</span>{selected.id.slice(0, 8)}</p>
            </div>
          )}

          <div className="report-notes">
            <div className="report-notes-head">
              <label htmlFor="report-notes-input">Developer notes (private, encrypted)</label>
              {notesStatus && <span className="notes-state" role="status">{notesStatus}</span>}
            </div>
            <div className="report-notes-row">
              <textarea
                id="report-notes-input"
                rows={2}
                placeholder="Internal notes, estimate ideas, follow-up reminders..."
                value={notesDraft}
                onChange={e => {
                  setNotesDraft(e.target.value);
                  if (notesStatus) setNotesStatus('');
                }}
              />
              <button
                type="button"
                className="btn btn-ghost"
                onClick={saveNotes}
                disabled={savingWorkflow || notesDraft === (selected.notes || '')}
              >
                {savingWorkflow ? 'Saving...' : 'Save notes'}
              </button>
            </div>
          </div>

          {detailView === 'json' ? (
            <pre className="report-json">{JSON.stringify(selected, null, 2)}</pre>
          ) : (
            <ol className="report-answers">
              {selected.answers.map((a, i) => (
                <li key={i}>
                  <p className="report-q">{a.q}</p>
                  <ul>
                    {a.a.map((v, j) => <li key={j}>{v}</li>)}
                  </ul>
                </li>
              ))}
            </ol>
          )}

          <div className="report-detail-foot">
            <button className="btn btn-ghost" type="button" onClick={copyMarkdown}>
              {copiedMd ? 'Copied!' : 'Copy (.md)'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => window.print()}>
              Print / PDF
            </button>
            <a className="btn btn-ghost" href={`/api/reports/${selected.id}/download?format=md`}>Brief (.md)</a>
            <a className="btn btn-ghost" href={`/api/reports/${selected.id}/download?format=json`}>Data (.json)</a>
            <button className="btn btn-ghost btn-danger" type="button" onClick={() => removeReport(selected.id)}>Delete</button>
          </div>
        </div>
      )}

      {screen === 'list' && (
        <>
          <p className="admin-stats">
            {reports.length} {reports.length === 1 ? 'brief' : 'briefs'} · {reports.filter(r => (r.status || 'new') === 'new').length} new · {weekCount} in the last 7 days · {totalAnswers} {totalAnswers === 1 ? 'answer' : 'answers'} collected
          </p>

          <div className="admin-toolbar">
            <label className="admin-search-label">
              Search reports
              <span className="search-wrap">
                <input
                  className="line"
                  type="search"
                  placeholder="Name, org, contact, notes, or answers..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    Clear
                  </button>
                )}
              </span>
            </label>
            <label className="admin-select-label">
              Status
              <select className="line" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="all">All statuses</option>
                {STATUS_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="admin-select-label">
              Sort
              <select className="line" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name">Name A-Z</option>
              </select>
            </label>
            <div className="admin-range" role="group" aria-label="Filter by date">
              {[['all', 'All'], ['7', '7 days'], ['30', '30 days']].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={'range-btn' + (range === value ? ' is-on' : '')}
                  onClick={() => setRange(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {reports.length === 0 ? (
            <p className="admin-empty">No briefs yet. They appear here as clients submit the form.</p>
          ) : visible.length === 0 ? (
            <p className="admin-empty">No reports match your filters.</p>
          ) : (
            <ul className="report-list">
              {visible.map(r => (
                <li className="report" key={r.id}>
                  <div className="report-info">
                    <div className="report-title-row">
                      <p className="report-name">{r.meta.name || 'Unnamed client'}</p>
                      <span className={`status-badge status-${r.status || 'new'}`}>{statusLabel(r.status)}</span>
                    </div>
                    <p className="report-sub">
                      {r.meta.org && <span>{r.meta.org} · </span>}
                      {r.meta.contact && <span>{r.meta.contact} · </span>}
                      {new Date(r.submittedAt).toLocaleString()} · {r.count} answers
                      {r.notes ? ' · Has notes' : ''}
                    </p>
                  </div>
                  <div className="report-actions">
                    <button className="btn" type="button" onClick={() => openReport(r.id)}>View</button>
                    <a className="btn btn-ghost" href={`/api/reports/${r.id}/download?format=md`}>Brief (.md)</a>
                    <a className="btn btn-ghost" href={`/api/reports/${r.id}/download?format=json`}>Data (.json)</a>
                    <button className="btn btn-ghost btn-danger" type="button" onClick={() => removeReport(r.id)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
