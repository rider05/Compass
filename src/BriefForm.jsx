import { useEffect, useState } from 'react';
import { sections, allQuestions } from './questions.js';

const emptyMeta = { name: '', date: '', org: '', contact: '' };
const navLabels = ['About', 'Users', 'Features', 'Design', 'Devices', 'Content', 'Timeline', 'Support', 'Final'];
const DRAFT_KEY = 'compass-draft';

export default function BriefForm() {
  const [meta, setMeta] = useState(emptyMeta);
  const [answers, setAnswers] = useState({});
  const [other, setOther] = useState({});
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);

  /* Restore a draft from this browser, then keep it updated as the client types. */
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (draft && (draft.meta || draft.answers || draft.other)) {
        setMeta({ ...emptyMeta, ...draft.meta });
        setAnswers(draft.answers || {});
        setOther(draft.other || {});
        setDraftRestored(true);
      }
    } catch { /* no usable draft */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ meta, answers, other }));
    } catch { /* storage may be blocked */ }
  }, [meta, answers, other]);

  function discardDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    setMeta(emptyMeta);
    setAnswers({});
    setOther({});
    setDraftRestored(false);
  }

  function toggle(q, option) {
    setAnswers(prev => {
      const cur = prev[q.id] || [];
      if (q.type === 'single') return { ...prev, [q.id]: [option] };
      const next = cur.includes(option) ? cur.filter(v => v !== option) : [...cur, option];
      return { ...prev, [q.id]: next };
    });
  }

  function isChecked(q, option) {
    return (answers[q.id] || []).includes(option);
  }

  function setText(id, value) {
    setAnswers(prev => ({ ...prev, [id]: value }));
  }

  function setOtherText(id, value) {
    setOther(prev => ({ ...prev, [id]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    setStatus('saving');
    setError('');

    const payloadAnswers = allQuestions.map(q => {
      let picked = [];
      const a = answers[q.id];
      if (Array.isArray(a)) picked = [...a];
      else if (typeof a === 'string' && a.trim()) picked = [a.trim()];

      if (q.other) {
        const extra = (other[q.id] || '').trim();
        if (extra) {
          const entry = `Other: ${extra}`;
          const idx = picked.indexOf('Other');
          if (idx >= 0) picked[idx] = entry;
          else picked.push(entry);
        }
      }
      return picked.length ? { q: `${q.num} ${q.text}`, a: picked } : null;
    }).filter(Boolean);

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta, answers: payloadAnswers })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not submit the brief.');
      }
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setStatus('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setStatus('error');
      setError(err.message);
    }
  }

  const answeredCount = allQuestions.filter(q => {
    const a = answers[q.id];
    const hasAnswer = Array.isArray(a) ? a.length > 0 : typeof a === 'string' && a.trim() !== '';
    return hasAnswer || Boolean((other[q.id] || '').trim());
  }).length;

  if (status === 'done') {
    return (
      <div className="done-panel">
        <p className="done-kicker">Brief received</p>
        <p className="done-title">Thank you.</p>
        <p className="done-text">
          Your answers have been sent to the developer. You will hear back with a
          proposal or a follow-up question.
        </p>
        <button
          className="btn"
          type="button"
          onClick={() => {
            setMeta(emptyMeta);
            setAnswers({});
            setOther({});
            setStatus('idle');
          }}
        >
          Fill in another brief
        </button>
      </div>
    );
  }

  return (
    <>
      <nav className="nav" aria-label="Document sections">
        <div className="nav-track">
          {sections.map((s, i) => (
            <a key={s.num} href={`#s${s.num}`}>
              <span>{s.num}</span>{navLabels[i]}
            </a>
          ))}
        </div>
      </nav>

      <div className="doc">
        <aside className="why">
          <span className="why-dot" aria-hidden="true" />
          <div>
            <strong>Before you start</strong>
            <p>
              Use this brief to describe what you want to build, who it is for, what problem it
              should solve, and what a successful result looks like. You do not need technical
              knowledge - answer in your own words. If you are unsure, write <em>Not sure</em> or
              leave the answer blank.
            </p>
          </div>
        </aside>

        <form onSubmit={submit} noValidate>
          <div className="meta">
            <label>Your name<input type="text" value={meta.name} onChange={e => setMeta({ ...meta, name: e.target.value })} /></label>
            <label>Date<input type="date" value={meta.date} onChange={e => setMeta({ ...meta, date: e.target.value })} /></label>
            <label>Business / organization<input type="text" value={meta.org} onChange={e => setMeta({ ...meta, org: e.target.value })} /></label>
            <label>Email / phone<input type="text" value={meta.contact} onChange={e => setMeta({ ...meta, contact: e.target.value })} /></label>
          </div>

          {draftRestored && (
            <p className="draft-hint">
              Draft restored from your last visit.
              <button type="button" className="link-btn" onClick={discardDraft}>Start fresh</button>
            </p>
          )}

          {sections.map(s => (
            <section key={s.num} id={`s${s.num}`}>
              <div className="sec-head">
                <span className="sec-num">{s.num}</span>
                <div className="sec-heading">
                  <h2 className="sec-title">{s.title}</h2>
                  <p className="sec-sub">{s.sub}</p>
                </div>
              </div>

              {s.questions.map(q => (
                <div className="q" key={q.id}>
                  <p className="q-title"><span className="num">{q.num}</span>{q.text}</p>

                  {q.type === 'long' && (
                    <textarea
                      rows={q.rows || 2}
                      value={answers[q.id] || ''}
                      onChange={e => setText(q.id, e.target.value)}
                    />
                  )}

                  {q.type === 'text' && (
                    <input
                      className="line"
                      type="text"
                      value={answers[q.id] || ''}
                      onChange={e => setText(q.id, e.target.value)}
                    />
                  )}

                  {(q.type === 'multi' || q.type === 'single') && (
                    <div className="opts">
                      {q.options.map(o => (
                        <label className="opt" key={o}>
                          <input
                            type={q.type === 'single' ? 'radio' : 'checkbox'}
                            name={q.id}
                            checked={isChecked(q, o)}
                            onChange={() => toggle(q, o)}
                          />
                          {o}
                        </label>
                      ))}
                      {q.other && (
                        <label className="opt">
                          <input
                            type={q.type === 'single' ? 'radio' : 'checkbox'}
                            name={q.id}
                            checked={isChecked(q, 'Other')}
                            onChange={() => toggle(q, 'Other')}
                          />
                          Other:
                          <input
                            className="other"
                            type="text"
                            value={other[q.id] || ''}
                            onChange={e => setOtherText(q.id, e.target.value)}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </section>
          ))}

          <div className="submit-bar">
            <button className="btn" type="submit" disabled={status === 'saving'}>
              {status === 'saving' ? 'Sending...' : 'Submit your brief'}
            </button>
            <p className="submit-hint">
              {answeredCount} of {allQuestions.length} questions answered. Your answers are sent directly to the developer.
            </p>
            {status === 'error' && <p className="form-error" role="alert">{error}</p>}
          </div>
        </form>
      </div>
    </>
  );
}
