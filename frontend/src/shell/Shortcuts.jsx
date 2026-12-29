// Keyboard shortcuts dialog, opened from the Help menu. Only shortcuts that really exist are listed.
import { shell, useShell } from './store.js';

const KEYS = [
  ['Ctrl K  or  ⌘ K', 'Jump to the search box (leads, searches, collections)'],
  ['↑  ↓  Enter', 'Move through search results and open one'],
  ['Esc', 'Close the search results, a menu or an open dialog'],
  ['Tab  /  Shift Tab', 'Move between controls; focus stays inside an open dialog'],
];

export default function Shortcuts() {
  const S = useShell();
  if (!S.shortcutsOpen) return null;
  const close = () => shell.set({ shortcutsOpen: false });
  return (
    <>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(8,6,5,.62)', zIndex: 70, animation: 'fd .2s ease-out' }} />
      <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 'min(460px,calc(100vw - 32px))', background: '#141010', border: '1px solid #352a26', borderRadius: 14, zIndex: 80, boxShadow: '0 30px 80px rgba(0,0,0,.65)', animation: 'pop .18s ease-out' }}>
        <div style={{ padding: '18px 20px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h2 className="h2" style={{ fontSize: 18 }}>Keyboard shortcuts</h2>
          <button aria-label="Close" onClick={close} className="ib"><svg className="i" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href="#i-x" /></svg></button>
        </div>
        <dl style={{ margin: 0, padding: '8px 20px 20px', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px 18px', fontSize: 13 }}>
          {KEYS.map(([k, d]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt className="mono" style={{ color: '#ff9a66', whiteSpace: 'nowrap' }}>{k}</dt>
              <dd style={{ margin: 0, color: '#b8aea8' }}>{d}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
