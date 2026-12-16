import { useEffect, useState } from 'react';

export default function Admin() {
  const [me, setMe] = useState(null);
  const [reports, setReports] = useState([]);
  const [screen, setScreen] = useState('list'); // list | detail | settings | questions
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [range, setRange] = useState('all');
  const [selected, setSelected] = useState(null);
  const [detailView, setDetailView] = useState('formatted');
  const [refreshSecs, setRefreshSecs] = useState(() => {
    try { return Number(localStorage.getItem('compass-refresh')) || 0; } catch { return 0; }
  });
  const [config, setConfig] = useState(null);
  const [questionSections, setQuestionSections] = useState(null);
  const [questionsStatus, setQuestionsStatus] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function loadReports() {
    const res = await fetch('/api/reports');
    if (res.ok) setReports(await res.json());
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

  /* Ask the browser's password manager to save this login.
     Credential Management covers Chrome/Edge; other browsers use their own
     form heuristics - they see the filled form unmount after a successful sign-in. */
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
      setSelected(await res.json());
      setDetailView('formatted');
      setScreen('detail');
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

  function editSection(si, field, value) {
    setQuestionSections(prev => prev.map((s, i) => (i === si ? { ...s, [field]: value } : s)));
  }

  function editQuestion(si, qi, field, value) {
    setQuestionSections(prev => prev.map((s, i) => (i !== si ? s : {
      ...s,
      questions: s.questions.map((q, j) => (j === qi ? { ...q, [field]: value } : q))
    })));
  }

  async function saveQuestions() {
    setQuestionsStatus('Saving...');
    try {
      const res = await fetch('/api/questions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(questionSections)
      });
      if (!res.ok) throw new Error();
      setQuestionSections(await res.json());
      setQuestionsStatus('Saved. The brief now uses these questions.');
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
      setQuestionSections(await res.json());
      setQuestionsStatus('Reset to the original questions.');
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
    .filter(r => `${r.meta.name} ${r.meta.org}`.toLowerCase().includes(needle))
    .filter(r => cutoff === 0 || new Date(r.submittedAt).getTime() >= cutoff)
    .sort((a, b) => {
      if (sort === 'oldest') return new Date(a.submittedAt) - new Date(b.submittedAt);
      if (sort === 'name') return (a.meta.name || '').localeCompare(b.meta.name || '');
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });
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
              <button className="btn btn-ghost" type="button" onClick={() => setScreen('settings')}>Settings</button>
              <a className="btn btn-ghost" href="/api/reports/export">Export all (.json)</a>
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
              <p className="setting-sub">Edit the wording of the brief's sections and questions.</p>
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
          {questionsStatus && <p className="admin-settings-note" role="status">{questionsStatus}</p>}
          {!questionSections ? (
            <p className="admin-empty">{questionsStatus ? '' : 'Loading the questionnaire...'}</p>
          ) : (
            <>
              {questionSections.map((s, si) => (
                <div className="admin-settings" key={si}>
                  <p className="setting-title">{s.num} · {s.title || 'Untitled section'}</p>
                  <label className="admin-field">
                    Section title
                    <input className="line" value={s.title} onChange={e => editSection(si, 'title', e.target.value)} />
                  </label>
                  <label className="admin-field">
                    Section intro
                    <input className="line" value={s.sub || ''} onChange={e => editSection(si, 'sub', e.target.value)} />
                  </label>
                  {s.questions.map((q, qi) => (
                    <div className="q-edit" key={q.id}>
                      <span className="q-edit-num">{q.num}</span>
                      <label className="admin-field">
                        Question
                        <input className="line" value={q.text} onChange={e => editQuestion(si, qi, 'text', e.target.value)} />
                      </label>
                      <label className="admin-field">
                        Placeholder
                        <input className="line" value={q.placeholder || ''} onChange={e => editQuestion(si, qi, 'placeholder', e.target.value)} />
                      </label>
                    </div>
                  ))}
                </div>
              ))}
              <div className="admin-settings-actions">
                <button className="btn" type="button" onClick={saveQuestions}>Save changes</button>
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
              <p className="report-name">{selected.meta.name || 'Unnamed client'}</p>
              <p className="report-sub">
                {selected.meta.org && <span>{selected.meta.org} · </span>}
                {new Date(selected.submittedAt).toLocaleString()}
              </p>
            </div>
            <div className="report-detail-actions">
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

          {(selected.meta.contact || selected.meta.date) && (
            <div className="report-meta">
              {selected.meta.contact && <p><span>Email / phone</span>{selected.meta.contact}</p>}
              {selected.meta.date && <p><span>Client date</span>{selected.meta.date}</p>}
            </div>
          )}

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
            <a className="btn btn-ghost" href={`/api/reports/${selected.id}/download?format=md`}>Brief (.md)</a>
            <a className="btn btn-ghost" href={`/api/reports/${selected.id}/download?format=json`}>Data (.json)</a>
            <button className="btn btn-ghost btn-danger" type="button" onClick={() => removeReport(selected.id)}>Delete</button>
          </div>
        </div>
      )}

      {screen === 'list' && (
        <>
          <p className="admin-stats">
            {reports.length} briefs · {weekCount} in the last 7 days · {totalAnswers} answers collected
          </p>

          <div className="admin-toolbar">
            <label className="admin-search-label">
              Search reports
              <input className="line" type="search" value={query} onChange={e => setQuery(e.target.value)} />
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
                    <p className="report-name">{r.meta.name || 'Unnamed client'}</p>
                    <p className="report-sub">
                      {r.meta.org && <span>{r.meta.org} · </span>}
                      {new Date(r.submittedAt).toLocaleString()} · {r.count} answers
                    </p>
                  </div>
                  <div className="report-actions">
                    <button className="btn btn-ghost" type="button" onClick={() => openReport(r.id)}>View</button>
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
