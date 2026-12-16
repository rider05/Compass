import { useEffect, useRef, useState } from 'react';
import { sections as defaultSections } from './questions.js';

const emptyMeta = { name: '', date: '', org: '', contact: '' };
const DRAFT_KEY = 'compass-draft';

export default function BriefForm() {
  const [meta, setMeta] = useState(emptyMeta);
  const [answers, setAnswers] = useState({});
  const [other, setOther] = useState({});
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [sections, setSections] = useState(defaultSections);
  const stepRef = useRef(null);
  const prevStep = useRef(step);

  const totalSteps = sections.length + 1;
  const allQuestions = sections.flatMap(s => s.questions);

  /* Use the questionnaire stored by the developer, when there is one. */
  useEffect(() => {
    fetch('/api/questions')
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (Array.isArray(data) && data.length) setSections(data); })
      .catch(() => { /* keep the bundled default */ });
  }, []);

  /* If the questionnaire shrank, do not strand the wizard on a missing step. */
  useEffect(() => {
    if (step > sections.length) setStep(sections.length);
  }, [sections, step]);

  /* After moving between steps, scroll the step into view and put the caret in the first field. */
  useEffect(() => {
    if (prevStep.current !== step && stepRef.current) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stepRef.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      const el = stepRef.current.querySelector('input, textarea, select');
      if (el) el.focus({ preventScroll: true });
    }
    prevStep.current = step;
  }, [step]);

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

  function go(next) {
    setDir(next >= step ? 1 : -1);
    setStep(next);
  }

  /* Keyboard: arrows move between steps, 1-9 and 0 jump to a step. */
  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      /* Alt+1-0 jumps to a step from anywhere, even inside a field. */
      if (e.altKey) {
        const m = /^Digit([0-9])$/.exec(e.code);
        if (m) {
          const target = m[1] === '0' ? totalSteps - 1 : Number(m[1]) - 1;
          if (target < totalSteps) {
            e.preventDefault();
            go(target);
          }
        }
        return;
      }
      const t = e.target;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(Math.min(step + 1, totalSteps - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(Math.max(step - 1, 0));
      } else if (/^[0-9]$/.test(e.key)) {
        const target = e.key === '0' ? totalSteps - 1 : Number(e.key) - 1;
        if (target < totalSteps) {
          e.preventDefault();
          go(target);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, totalSteps]);

  async function submit() {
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

  const section = step === 0 ? null : sections[step - 1];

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
            setStep(0);
          }}
        >
          Fill in another brief
        </button>
      </div>
    );
  }

  return (
    <div className="doc">
      {step === 0 && (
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
      )}

      <div className="wizard">
        <div className="wizard-top">
          <div className="wizard-meta">
            <span className="wizard-section">
              {step === 0 ? 'Your details' : `${section.num} · ${section.title}`}
            </span>
            <span className="wizard-count">Step {step + 1} of {totalSteps}</span>
          </div>
          <div
            className="wizard-progress"
            role="progressbar"
            aria-label="Form progress"
            aria-valuemin={1}
            aria-valuemax={totalSteps}
            aria-valuenow={step + 1}
            style={{ gridTemplateColumns: `repeat(${totalSteps}, 1fr)` }}
          >
            {Array.from({ length: totalSteps }, (_, i) => (
              <span
                key={i}
                className={'wizard-tick' + (i < step ? ' is-done' : '') + (i === step ? ' is-current' : '')}
              />
            ))}
          </div>
          <p className="wizard-hint">
            <kbd>←</kbd><kbd>→</kbd> move between steps · <kbd>Alt</kbd> + <kbd>1-9</kbd> / <kbd>0</kbd> jump to a step
          </p>
        </div>

        {draftRestored && (
          <p className="draft-hint">
            Draft restored from your last visit.
            <button type="button" className="link-btn" onClick={discardDraft}>Start fresh</button>
          </p>
        )}

        <div className="wizard-step" ref={stepRef} key={step} style={{ '--from-x': dir < 0 ? '-24px' : '24px' }}>
          {step === 0 ? (
            <>
              <h2 className="wizard-title">Your details</h2>
              <p className="wizard-sub">Optional, but it helps me reply to you.</p>
              <div className="meta">
                <label>Your name<input type="text" placeholder="e.g. Joe" value={meta.name} onChange={e => setMeta({ ...meta, name: e.target.value })} /></label>
                <label>Date<input type="date" value={meta.date} onChange={e => setMeta({ ...meta, date: e.target.value })} /></label>
                <label>Business / organization<input type="text" placeholder="e.g. Smith" value={meta.org} onChange={e => setMeta({ ...meta, org: e.target.value })} /></label>
                <label>Email / phone<input type="text" placeholder="e.g. joe@example.com" value={meta.contact} onChange={e => setMeta({ ...meta, contact: e.target.value })} /></label>
              </div>
            </>
          ) : (
            <>
              <h2 className="wizard-title">
                <span className="wizard-num">{section.num}</span>
                {section.title}
              </h2>
              <p className="wizard-sub">{section.sub}</p>

              {section.questions.map((q, i) => (
                <div className="q" key={q.id} style={{ '--i': i }}>
                  <p className="q-title"><span className="num">{q.num}</span>{q.text}</p>

                  {q.type === 'long' && (
                    <textarea
                      rows={q.rows || 2}
                      placeholder={q.placeholder}
                      value={answers[q.id] || ''}
                      onChange={e => setText(q.id, e.target.value)}
                    />
                  )}

                  {q.type === 'text' && (
                    <input
                      className="line"
                      type="text"
                      placeholder={q.placeholder}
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
                            placeholder="your answer"
                            value={other[q.id] || ''}
                            onChange={e => setOtherText(q.id, e.target.value)}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>

        <div className="wizard-nav">
          {step > 0 ? (
            <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>Back</button>
          ) : <span className="wizard-nav-spacer" />}
          <span className="wizard-progress-text">{answeredCount} of {allQuestions.length} answered</span>
          {step < totalSteps - 1 ? (
            <button type="button" className="btn" onClick={() => go(step + 1)}>Next</button>
          ) : (
            <button type="button" className="btn" onClick={submit} disabled={status === 'saving'}>
              {status === 'saving' ? 'Sending...' : 'Submit your brief'}
            </button>
          )}
        </div>

        {status === 'error' && <p className="form-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
