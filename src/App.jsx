import { useEffect, useState } from 'react';
import { Masthead } from './Header.jsx';
import BriefForm from './BriefForm.jsx';
import Admin from './Admin.jsx';

function currentPath() {
  return window.location.hash.replace(/^#/, '') || '/';
}

export default function App() {
  const [path, setPath] = useState(currentPath);

  useEffect(() => {
    const onHash = () => setPath(currentPath());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const isAdmin = path.startsWith('/admin');

  return (
    <main className="sheet">
      <Masthead admin={isAdmin} />
      {isAdmin ? <Admin /> : <BriefForm />}
      <footer className="footer">
        <span>Compass · Client Brief</span>
        <a href={isAdmin ? '#' : '#/admin'}>
          {isAdmin ? 'Back to the brief' : 'Developer sign-in'}
        </a>
      </footer>
    </main>
  );
}
