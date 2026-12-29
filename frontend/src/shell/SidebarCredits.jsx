import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { isAdmin } from '../lib/auth.js';

const fmt = (n) => Number(n).toLocaleString('en-US');
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(n));

// Shown to administrators only: what is left on the Scrapier account, plus today's use against our limit.
export default function SidebarCredits({ showLabels, collapsed }) {
  const [d, setD] = useState(null);
  const admin = isAdmin();

  useEffect(() => {
    if (!admin) return undefined;
    let alive = true;
    const load = () => api.get('/credits').then((r) => alive && setD(r)).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [admin]);

  if (!admin || !d) return null;
  const bal = d.scrapier?.balance;
  const { used, limit } = d.today;
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;

  if (collapsed) {
    return (
      <div title={`Scrapier credits left: ${bal != null ? fmt(bal) : 'unknown'}`} className="mono" style={{ fontSize: '10.5px', textAlign: 'center', color: '#f7f3f0' }}>
        {bal != null ? short(bal) : '—'}
      </div>
    );
  }
  if (!showLabels) return null;
  return (
    <div className="cr" style={{ padding: '10px 11px', borderRadius: '9px', background: '#141010', border: '1px solid #211b19' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '12px', color: '#b8aea8' }}>
        <span>Credits remaining</span>
      </div>
      <div className="mono" style={{ fontSize: '20px', fontWeight: 500, color: '#f7f3f0', margin: '4px 0 2px' }}>
        {bal != null ? fmt(bal) : 'Unavailable'}
      </div>
      <div style={{ fontSize: '11px', color: '#9a8f88' }}>Scrapier account balance</div>
      {limit ? (
        <>
          <div style={{ height: '4px', borderRadius: '3px', background: '#211b19', margin: '9px 0 6px', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, minWidth: used ? '2px' : 0, height: '100%', background: 'linear-gradient(90deg,#f2682a,#ff9a66)', borderRadius: '3px' }} />
          </div>
          <div className="mono" style={{ fontSize: '11px', color: '#9a8f88' }}>{fmt(used)} / {fmt(limit)} today</div>
        </>
      ) : null}
    </div>
  );
}
