import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';

// Header search. Finds leads, saved searches and collections; Ctrl/Cmd+K focuses it, arrows move, Enter opens, Escape closes.
export default function GlobalSearch() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null); // null = nothing searched yet
  const [state, setState] = useState('idle'); // idle | loading | error
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(0);
  const input = useRef(null);
  const box = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); } };
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); setState('idle'); return undefined; }
    setState('loading');
    let alive = true;
    const t = setTimeout(() => {
      api.get('/find?q=' + encodeURIComponent(term)).then((r) => { if (alive) { setRes(r); setState('idle'); setHot(0); } }).catch(() => { if (alive) setState('error'); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  const items = res ? [
    ...res.leads.map((l) => ({ kind: 'Lead', label: l.name, sub: [l.domain || 'No website', l.location].filter(Boolean).join(' · '), go: () => navigate('/leads?lead=' + l.id) })),
    ...res.searches.map((s) => ({ kind: 'Search', label: s.name || s.query, sub: [s.query, s.location].filter(Boolean).join(' · '), go: () => navigate('/saved') })),
    ...res.collections.map((c) => ({ kind: 'Collection', label: c.name, sub: '', go: () => navigate('/collections') })),
  ] : [];
  const pick = (it) => { setOpen(false); setQ(''); it.go(); };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHot((h) => Math.min(items.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHot((h) => Math.max(0, h - 1)); }
    else if (e.key === 'Enter' && items[hot]) pick(items[hot]);
  };
  const term = q.trim();
  return (
    <div ref={box} style={{ position: 'relative', width: 'min(320px,34vw)' }}>
      <span style={{ position: 'absolute', left: '11px', top: '9px', color: '#9a8f88', display: 'flex' }}>
        <svg className="i" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href="#i-search" /></svg>
      </span>
      <input
        ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
        placeholder="Search leads, domains, locations" aria-label="Global search" role="combobox" aria-expanded={open && term.length >= 2} aria-controls="global-search-results" autoComplete="off"
        style={{ width: '100%', height: '34px', borderRadius: '8px', background: '#141010', border: '1px solid #2d2421', color: '#f7f3f0', font: 'inherit', fontSize: '13px', padding: '0 44px 0 32px' }}
      />
      <span className="mono kbd" style={{ position: 'absolute', right: '8px', top: '7px', fontSize: '11px', color: '#9a8f88', border: '1px solid #352a26', borderRadius: '5px', padding: '1px 6px', background: '#1a1514', pointerEvents: 'none' }}>Ctrl K</span>
      {open && term.length >= 2 ? (
        <div id="global-search-results" role="listbox" className="menu" style={{ position: 'absolute', left: 0, right: 0, top: '40px', zIndex: 70, background: '#1a1514', border: '1px solid #352a26', borderRadius: '10px', padding: '6px', maxHeight: '60vh', overflowY: 'auto', minWidth: '300px' }}>
          {state === 'error' ? <div className="sub" style={{ padding: '10px' }}>Search failed. Try again.</div> : null}
          {state === 'loading' && !res ? <div className="sub" style={{ padding: '10px' }}>Searching…</div> : null}
          {state !== 'error' && res && items.length === 0 ? <div className="sub" style={{ padding: '10px' }}>{'No results for “' + term + '”.'}</div> : null}
          {items.map((it, i) => (
            <div key={i} role="option" aria-selected={i === hot} onMouseEnter={() => setHot(i)} onClick={() => pick(it)} style={{ display: 'flex', gap: '10px', padding: '8px 10px', borderRadius: '7px', cursor: 'pointer', background: i === hot ? '#241c19' : 'transparent' }}>
              <span className="mono" style={{ fontSize: '10.5px', color: '#9a8f88', width: '64px', flex: 'none', paddingTop: '2px' }}>{it.kind}</span>
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>
                {it.sub ? <span className="sub" style={{ fontSize: '11.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.sub}</span> : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
