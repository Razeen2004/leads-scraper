import { useEffect, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Sprite from './shell/Sprite.jsx';
import AppShell from './shell/AppShell.jsx';
import { routes } from './routes.js';
import Login from './pages/Login.jsx';
import { api } from './lib/api.js';
import { setUser as rememberUser } from './lib/auth.js';

// The design's navigation uses plain <a href="/leads"> links. This turns same-origin link clicks into
// client-side navigation so state outside the page (and the sidebar) is not reloaded.
function RouterBridge() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/')) return;
      e.preventDefault();
      navigate(href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out
  useEffect(() => {
    api.get('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);
  if (user === undefined) return null;
  rememberUser(user);
  if (user === null) return <Login onDone={setUser} />;
  return (
    <BrowserRouter>
      <Sprite />
      <RouterBridge />
      <Routes>
        <Route element={<AppShell />}>
          {routes.map(({ path, element: Page }) => (
            <Route key={path} path={path} element={<Page />} />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
