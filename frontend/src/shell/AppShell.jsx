import { useDialogA11y } from './dialogA11y.js';
import { useEffect, useRef } from 'react';
import { api } from '../lib/api.js';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { loadNotifs } from './notifs.js';
import Sidebar from './Sidebar.jsx';
import Toast from './Toast.jsx';
import ImportLeads from './ImportLeads.jsx';
import { shell, useShell } from './store.js';
import Shortcuts from './Shortcuts.jsx';

// Mounted once for every signed-in screen: the sidebar lives here and only the <Outlet /> changes.
export default function AppShell() {
  useDialogA11y();
  const S = useShell();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { shell.go = (p) => { shell.set({ menu: null }); navigate(p); }; }, [navigate]);
  useEffect(() => { loadNotifs(); }, [pathname]);
  // Live updates: poll a tiny "did anything change?" endpoint (faster while a task is running) and reload the current screen only when it did.
  const sig = useRef(null);
  const here = useRef(pathname);
  here.current = pathname;
  useEffect(() => {
    let alive = true, timer;
    const tick = async () => {
      let fast = false;
      if (document.visibilityState === 'visible') {
        try {
          const r = await api.get('/live');
          fast = r.running > 0;
          const s = JSON.stringify(r);
          if (sig.current !== null && sig.current !== s) shell.live[here.current]?.();
          sig.current = s;
          shell.set({ liveRunning: r.running });
        } catch { /* signed out or offline: the next tick tries again */ }
      }
      if (alive) timer = setTimeout(tick, fast ? 2500 : 6000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  useEffect(() => { const t = setInterval(loadNotifs, 30_000); return () => clearInterval(t); }, []);
  return (
    <div
      className="sc"
      style={{ '--t1': '#f7f3f0', '--t2': '#b8aea8', '--t3': '#9a8f88', '--bd': '#2d2421', '--bd2': '#211b19', display: 'flex', minHeight: '100vh', background: '#0a0807', color: '#f7f3f0', fontSize: '14px', lineHeight: '1.4', position: 'relative' }}
    >
      <Sidebar />
      <Outlet />
      <ImportLeads />
      <Shortcuts />
      <Toast msg={S.toast} />
    </div>
  );
}
