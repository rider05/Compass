import { useEffect, useRef, useState } from 'react';
import { sections as defaultSections } from './questions.js';

const DRAFT_KEY = 'compass-draft';

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeEmptyMeta() {
  return { name: '', date: todayISO(), org: '', contact: '', phone: '', address: '' };
}

function buildPayloadAnswers(questions, answers, other) {
  return questions.map(q => {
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
    return picked.length ? { id: q.id, q: `${q.num} ${q.text}`, a: picked } : null;
  }).filter(Boolean);
}

function toClientMarkdown(meta, payloadAnswers) {
  const lines = ['# Compass - Client Brief', ''];
  if (meta.name) lines.push(`- **Name:** ${meta.name}`);
  if (meta.org) lines.push(`- **Business / organization:** ${meta.org}`);
  if (meta.contact) lines.push(`- **Email:** ${meta.contact}`);
  if (meta.phone) lines.push(`- **Contact number:** ${meta.phone}`);
  if (meta.address) lines.push(`- **Address:** ${meta.address}`);
  if (meta.date) lines.push(`- **Date:** ${meta.date}`);
  lines.push('');
  for (const item of payloadAnswers) {
    lines.push(`## ${item.q}`, '');
    for (const v of item.a) lines.push(`- ${v}`);
    lines.push('');
  }
  return lines.join('\n');
}

function downloadMarkdown(meta, payloadAnswers) {
  const md = toClientMarkdown(meta, payloadAnswers);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (meta.org || meta.name || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client';
  a.href = url;
  a.download = `compass-brief-${slug}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function BriefForm({ sections = defaultSections }) {
  const [meta, setMeta] = useState(makeEmptyMeta);
  const [answers, setAnswers] = useState({});
  const [other, setOther] = useState({});
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const stepRef = useRef(null);
  const prevStep = useRef(step);

  const totalSteps = sections.length + 2;
  const reviewStep = totalSteps - 1;
  const isReview = step === reviewStep;
  const allQuestions = sections.flatMap(s => s.questions);

  /* If the questionnaire shrank, do not strand the wizard on a missing step. */
  useEffect(() => {
    if (step > totalSteps - 1) setStep(totalSteps - 1);
  }, [totalSteps, step]);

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
        const hasSavedContent =
          Object.values(draft.answers || {}).some(v => (Array.isArray(v) ? v.length > 0 : Boolean(String(v || '').trim()))) ||
          Object.values(draft.other || {}).some(v => Boolean(String(v || '').trim())) ||
          Boolean((draft.meta && (draft.meta.name || draft.meta.org || draft.meta.contact || draft.meta.phone || draft.meta.address)));
        setMeta({ ...makeEmptyMeta(), ...draft.meta });
        setAnswers(draft.answers || {});
        setOther(draft.other || {});
        if (hasSavedContent) setDraftRestored(true);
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
    setMeta(makeEmptyMeta());
    setAnswers({});
    setOther({});
    setDraftRestored(false);
    setStep(0);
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
    const bounded = Math.max(0, Math.min(next, totalSteps - 1));
    setDir(bounded >= step ? 1 : -1);
    setError('');
    setStatus(s => (s === 'error' ? 'idle' : s));
    setStep(bounded);
  }

  function isQuestionAnswered(q) {
    const a = answers[q.id];
    const hasAnswer = Array.isArray(a) ? a.length > 0 : typeof a === 'string' && a.trim() !== '';
    return hasAnswer || Boolean((other[q.id] || '').trim());
  }

  function stepLabel(i) {
    if (i === 0) return 'Your details';
    if (i === reviewStep) return 'Review & submit';
    const sec = sections[i - 1];
    return `${sec.num} · ${sec.title}`;
  }

  function stepHasContent(i) {
    if (i === 0) return Boolean(meta.name.trim() || meta.org.trim() || meta.contact.trim());
    if (i === reviewStep) return false;
    return sections[i - 1].questions.some(isQuestionAnswered);
  }

  /* Keyboard: arrows move between steps, 1-9 and 0 jump to a step. */
  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.altKey) {
        const m = /^Digit([0-9])$/.exec(e.code);
        if (m) {
          const target = m[1] === '0' ? Math.min(9, totalSteps - 1) : Number(m[1]) - 1;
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
        const target = e.key === '0' ? Math.min(9, totalSteps - 1) : Number(e.key) - 1;
        if (target < totalSteps) {
          e.preventDefault();
          go(target);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, totalSteps]);

  const payloadAnswers = buildPayloadAnswers(allQuestions, answers, other);
  const answeredCount = payloadAnswers.length;

  async function submit() {
    if (!payloadAnswers.length) {
      setStatus('error');
      setError('Please answer at least one question before submitting your brief.');
      return;
    }

    setStatus('saving');
    setError('');

    const apiAnswers = payloadAnswers.map(({ q, a }) => ({ q, a }));

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta, answers: apiAnswers })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not submit the brief.');
      }
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setLastSubmitted({ meta: { ...meta }, answers: payloadAnswers });
      setStatus('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setStatus('error');
      setError(err.message);
    }
  }

  const section = step > 0 && !isReview ? sections[step - 1] : null;
  const missingContact = !meta.name.trim() && !meta.contact.trim();

  if (status === 'done') {
    return (
      <div className="done-panel">
        <p className="done-kicker">Brief received</p>
        <p className="done-title">Thank you.</p>
        <p className="done-text">
          Your answers have been sent to the developer. You will hear back with a
          proposal or a follow-up question.
        </p>
        <div className="done-actions">
          {lastSubmitted && (
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => downloadMarkdown(lastSubmitted.meta, lastSubmitted.answers)}
            >
              Download copy (.md)
            </button>
          )}
          <button
            className="btn"
            type="button"
            onClick={() => {
              setMeta(makeEmptyMeta());
              setAnswers({});
              setOther({});
              setDraftRestored(false);
              setLastSubmitted(null);
              setStatus('idle');
              setStep(0);
            }}
          >
            Fill in another brief
          </button>
        </div>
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
            <span className="wizard-section">{stepLabel(step)}</span>
            <div className="wizard-meta-right">
              <label className="wizard-jump-label">
                <span className="sr-only">Jump to step</span>
                <select
                  className="wizard-jump"
                  aria-label="Jump to step"
                  value={step}
                  onChange={e => go(Number(e.target.value))}
                >
                  {Array.from({ length: totalSteps }, (_, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {stepLabel(i)}
                    </option>
                  ))}
                </select>
              </label>
              <span className="wizard-count">Step {step + 1} of {totalSteps}</span>
            </div>
          </div>
          <div
            className="wizard-progress"
            role="navigation"
            aria-label="Form steps"
            style={{ gridTemplateColumns: `repeat(${totalSteps}, 1fr)` }}
          >
            {Array.from({ length: totalSteps }, (_, i) => {
              const label = `Step ${i + 1}: ${stepLabel(i)}`;
              const hasContent = stepHasContent(i);
              return (
                <button
                  key={i}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-current={i === step ? 'step' : undefined}
                  onClick={() => go(i)}
                  className={
                    'wizard-tick' +
                    (i < step ? ' is-done' : '') +
                    (i === step ? ' is-current' : '') +
                    (hasContent ? ' is-answered' : '')
                  }
                />
              );
            })}
          </div>
          <p className="wizard-hint">
            <kbd>←</kbd><kbd>→</kbd> move between steps · click any bar above or use the menu to jump
          </p>
        </div>

        {draftRestored && (
          <p className="draft-hint">
            <span>Draft restored from your last visit. Changes save automatically in this browser.</span>
            <button type="button" className="link-btn" onClick={discardDraft}>Start fresh</button>
          </p>
        )}

        <div className="wizard-step" ref={stepRef} key={step} style={{ '--from-x': dir < 0 ? '-24px' : '24px' }}>
          {step === 0 ? (
            <>
              <h2 className="wizard-title">Your details</h2>
              <p className="wizard-sub">Optional, but adding a name and email or phone helps me reply with a proposal.</p>
              <div className="meta">
                <label>Your name<input type="text" placeholder="e.g. Joe" value={meta.name} onChange={e => setMeta({ ...meta, name: e.target.value })} /></label>
                <label>Date<input type="date" value={meta.date} onChange={e => setMeta({ ...meta, date: e.target.value })} /></label>
                <label>Business / organization<input type="text" placeholder="e.g. Smith" value={meta.org} onChange={e => setMeta({ ...meta, org: e.target.value })} /></label>
                <label>Email<input type="email" placeholder="e.g. joe@example.com" value={meta.contact} onChange={e => setMeta({ ...meta, contact: e.target.value })} /></label>
                <label>Contact number<input type="tel" placeholder="e.g. +91 98765 43210" value={meta.phone} onChange={e => setMeta({ ...meta, phone: e.target.value })} /></label>
                <label>Address<input type="text" placeholder="e.g. 12 MG Road, Bengaluru 560001" value={meta.address} onChange={e => setMeta({ ...meta, address: e.target.value })} /></label>
              </div>
            </>
          ) : isReview ? (
            <div className="review-panel">
              <div className="review-head">
                <div>
                  <h2 className="wizard-title">Review & submit</h2>
                  <p className="wizard-sub">
                    Check your answers below before sending. You have answered {answeredCount} of {allQuestions.length} questions.
                  </p>
                </div>
                <div className="review-tools">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => downloadMarkdown(meta, payloadAnswers)}
                    disabled={!payloadAnswers.length}
                  >
                    Download (.md)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => window.print()}
                  >
                    Print / PDF
                  </button>
                </div>
              </div>

              {missingContact && (
                <div className="review-notice" role="status">
                  <span>No name or contact email/phone was entered yet. Add one if you would like a reply.</span>
                  <button type="button" className="link-btn" onClick={() => go(0)}>Add contact details</button>
                </div>
              )}

              <div className="review-card">
                <div className="review-card-head">
                  <p className="review-card-title">Your details</p>
                  <button type="button" className="link-btn" onClick={() => go(0)}>Edit</button>
                </div>
                <div className="review-meta-grid">
                  <p><span>Name</span>{meta.name.trim() || 'Not provided'}</p>
                  <p><span>Date</span>{meta.date || 'Not provided'}</p>
                  <p><span>Organization</span>{meta.org.trim() || 'Not provided'}</p>
                  <p><span>Email / phone</span>{meta.contact.trim() || 'Not provided'}</p>
                </div>
              </div>

              {sections.map((sec, si) => {
                const secAnswers = buildPayloadAnswers(sec.questions, answers, other);
                return (
                  <div className="review-card" key={sec.num + si}>
                    <div className="review-card-head">
                      <div>
                        <p className="review-card-title">{sec.num} · {sec.title}</p>
                        <p className="review-card-sub">{secAnswers.length} of {sec.questions.length} answered</p>
                      </div>
                      <button type="button" className="link-btn" onClick={() => go(si + 1)}>Edit</button>
                    </div>
                    {secAnswers.length === 0 ? (
                      <p className="review-empty">No questions answered in this section.</p>
                    ) : (
                      <ul className="review-answers">
                        {secAnswers.map(item => (
                          <li key={item.id}>
                            <p className="review-q">{item.q}</p>
                            <p className="review-a">{item.a.join(' · ')}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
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
          {!isReview ? (
            <button type="button" className="btn" onClick={() => go(step + 1)}>
              {step === reviewStep - 1 ? 'Review brief' : 'Next'}
            </button>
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
