import { useEffect, useState } from 'react';

export default function Admin() {
  const [me, setMe] = useState(null);
  const [reports, setReports] = useState([]);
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
      setMe({ authed: true, user: data.user });
      setPassword('');
      loadReports();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    setMe({ authed: false, user: null });
    setReports([]);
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

  return (
    <div className="admin">
      <div className="admin-head">
        <div>
          <p className="done-kicker">Developer access</p>
          <h2 className="login-title">Submitted briefs</h2>
        </div>
        <button className="btn btn-ghost" type="button" onClick={logout}>Sign out</button>
      </div>

      {reports.length === 0 ? (
        <p className="admin-empty">No briefs yet. They appear here as clients submit the form.</p>
      ) : (
        <ul className="report-list">
          {reports.map(r => (
            <li className="report" key={r.id}>
              <div className="report-info">
                <p className="report-name">{r.meta.name || 'Unnamed client'}</p>
                <p className="report-sub">
                  {r.meta.org && <span>{r.meta.org} · </span>}
                  {new Date(r.submittedAt).toLocaleString()} · {r.count} answers
                </p>
              </div>
              <div className="report-actions">
                <a className="btn btn-ghost" href={`/api/reports/${r.id}/download?format=md`}>Brief (.md)</a>
                <a className="btn btn-ghost" href={`/api/reports/${r.id}/download?format=json`}>Data (.json)</a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
