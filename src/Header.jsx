import { useEffect, useRef, useState } from 'react';

function preferredTheme() {
  const saved = (() => {
    try { return localStorage.getItem('brief-theme'); } catch { return null; }
  })();
  if (saved) return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function Masthead({ admin = false, questionCount = 42, stepCount = 11 }) {
  const [theme, setTheme] = useState(preferredTheme);
  const btnRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('brief-theme', next); } catch { /* storage may be blocked */ }
      setTheme(next);
    };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !reduce && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      document.documentElement.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
      document.documentElement.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
      document.startViewTransition({ update: apply, types: ['theme'] });
    } else {
      apply();
    }
  }

  return (
    <header className="masthead">
      <div className="masthead-strip">
        <span>{admin ? 'Compass · Developer Console' : 'Compass · Digital Project Discovery'}</span>
        <span className="strip-right">
          <span>{admin ? 'Admin' : 'Client Brief'}</span>
          <button
            ref={btnRef}
            className="theme-toggle"
            type="button"
            onClick={toggle}
            aria-pressed={theme === 'dark'}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </span>
      </div>
      <h1>
        Compass
        <svg className="compass-mark" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeOpacity=".38" strokeWidth="3" />
          <g className="compass-needle">
            <polygon points="60,16 69,60 60,53 51,60" fill="currentColor" />
            <polygon points="60,104 51,60 60,67 69,60" fill="currentColor" opacity=".32" />
          </g>
          <circle cx="60" cy="60" r="5" fill="currentColor" />
        </svg>
      </h1>
      <p className="lede">
        {admin
          ? 'Review, search and export the briefs clients have submitted through the questionnaire.'
          : 'A general-purpose client questionnaire for websites, web applications, mobile apps, software, portals and digital products.'}
      </p>
      <ul className="masthead-chips">
        {admin ? (
          <>
            <li>Submitted briefs</li>
            <li>Search & filters</li>
            <li>Export .md / .json</li>
          </>
        ) : (
          <>
            <li>{questionCount} {questionCount === 1 ? 'question' : 'questions'}</li>
            <li>{stepCount} steps</li>
            <li>No technical knowledge required</li>
          </>
        )}
      </ul>
    </header>
  );
}
