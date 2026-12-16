import { useEffect, useState } from 'react';
import { Masthead } from './Header.jsx';
import BriefForm from './BriefForm.jsx';
import Admin from './Admin.jsx';
import { sections as defaultSections } from './questions.js';

function currentPath() {
  return window.location.hash.replace(/^#/, '') || '/';
}

export default function App() {
  const [path, setPath] = useState(currentPath);
  const [sections, setSections] = useState(defaultSections);

  useEffect(() => {
    const onHash = () => setPath(currentPath());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    fetch('/api/questions')
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (Array.isArray(data) && data.length) setSections(data); })
      .catch(() => { /* keep the bundled default */ });
  }, []);

  const isAdmin = path.startsWith('/admin');
  const questionCount = sections.reduce((n, s) => n + s.questions.length, 0);
  const stepCount = sections.length + 2;

  return (
    <main className="sheet">
      <Masthead admin={isAdmin} questionCount={questionCount} stepCount={stepCount} />
      {isAdmin ? (
        <Admin onQuestionsChange={next => { if (Array.isArray(next) && next.length) setSections(next); }} />
      ) : (
        <BriefForm sections={sections} />
      )}
      <footer className="footer">
        <span>Compass · Client Brief</span>
        <a href={isAdmin ? '#' : '#/admin'}>
          {isAdmin ? 'Back to the brief' : 'Developer sign-in'}
        </a>
      </footer>
    </main>
  );
}
