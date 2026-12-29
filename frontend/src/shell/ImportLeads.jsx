// "Import CSV" dialog, opened from Collections and Lead Generation. The file is read in the browser and sent as plain
// text to POST /api/import/leads, which adds new leads, skips ones already in the workspace and fills a collection.
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api.js';
import { shell, useShell } from './store.js';

const nice = (n) => Number(n).toLocaleString('en-US');

export default function ImportLeads() {
  const S = useShell();
  const open = !!S.importOpen;
  const [file, setFile] = useState(null);       // { name, size, text }
  const [cols, setCols] = useState([]);
  const [target, setTarget] = useState('new');  // 'new' | 'none' | a collection id
  const [newName, setNewName] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!open) return;
    setFile(null); setErr(''); setDone(null); setTarget('new'); setNewName(''); setMinScore(0);
    api.get('/collections').then((r) => setCols(r.collections)).catch(() => {});
  }, [open]);
  if (!open) return null;

  const close = () => { shell.set({ importOpen: false }); if (done) window.location.reload(); };
  const pick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr('');
    if (f.size > 40 * 1024 * 1024) { setErr('That file is over 40 MB. Split it and import the parts.'); return; }
    const text = await f.text();
    const header = text.slice(0, text.search(/\r?\n/) > 0 ? text.search(/\r?\n/) : 400).toLowerCase();
    if (!/name|business|company/.test(header)) { setErr('This does not look like a lead list: the first row needs a "name" column.'); setFile(null); return; }
    setFile({ name: f.name, size: f.size, text, rows: Math.max(0, (text.match(/\n/g) || []).length) });
    if (!newName) setNewName(f.name.replace(/\.csv$/i, '').replace(/[_-]+/g, ' ').trim());
  };
  const run = async () => {
    if (!file || busy) return;
    setBusy(true); setErr('');
    const qs = new URLSearchParams({ filename: file.name });
    if (minScore > 0) qs.set('minScore', String(minScore));
    if (target === 'new' && newName.trim()) qs.set('collectionName', newName.trim());
    else if (target !== 'new' && target !== 'none') qs.set('collectionId', target);
    try {
      const res = await fetch(`/api/import/leads?${qs}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'text/csv' }, body: file.text });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error || `Import failed (${res.status})`, res.status, data);
      setDone(data);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <>
      <div onClick={busy ? undefined : close} style={{ position: 'fixed', inset: 0, background: 'rgba(8,6,5,.62)', zIndex: 70, animation: 'fd .2s ease-out' }} />
      <div role="dialog" aria-modal="true" aria-label="Import leads from CSV" style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 'min(520px,calc(100vw - 32px))', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', background: '#141010', border: '1px solid #352a26', borderRadius: 14, zIndex: 80, boxShadow: '0 30px 80px rgba(0,0,0,.65)', animation: 'pop .18s ease-out' }}>
        <div style={{ padding: '18px 20px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <h2 className="h2" style={{ fontSize: 18 }}>Import leads from CSV</h2>
          <button aria-label="Close" onClick={close} className="ib" disabled={busy}><svg className="i" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href="#i-x" /></svg></button>
        </div>
        {done ? (
          <div style={{ padding: '8px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div role="status" style={{ fontSize: 14, lineHeight: 1.6 }}>
              <strong style={{ color: '#36C98F' }}>{nice(done.imported)} new leads imported.</strong>
              <div className="sub">{nice(done.duplicates)} were already in this workspace, {nice(done.skipped)} skipped (no name{minScore ? ' or below the minimum score' : ''}).</div>
              {done.collection ? <div className="sub">{nice(done.addedToCollection)} added to “{done.collection.name}”.</div> : null}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="hv" onClick={close} style={{ padding: '0 14px', height: 36, borderRadius: 8, color: '#b8aea8' }}>Done</button>
              {done.collection ? <button className="pri" onClick={() => window.location.assign('/collections')}>Open collections</button> : <button className="pri" onClick={() => window.location.assign('/leads')}>View leads</button>}
            </div>
          </div>
        ) : (
          <div style={{ padding: '8px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="sub" style={{ fontSize: 13 }}>Works with the harvest files (<code>pure_leads.csv</code>) and with this app&rsquo;s own exports. Leads already in this workspace, matched by website or phone, are not added twice.</div>
            <label className="lbl">
              CSV file
              <input className="fld" type="file" accept=".csv,text/csv" onChange={pick} aria-label="CSV file" />
            </label>
            {file ? <div className="sub" style={{ fontSize: 12.5 }}>{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB · about {nice(file.rows)} rows</div> : null}
            <label className="lbl">
              Add the leads to
              <select className="fld" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Collection">
                <option value="new">A new collection</option>
                {cols.map((c) => <option key={c.id} value={c.id}>{c.name} ({c._count.leads})</option>)}
                <option value="none">No collection (leads only)</option>
              </select>
            </label>
            {target === 'new' ? (
              <label className="lbl">
                Collection name
                <input className="fld" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Qatar clinics" />
              </label>
            ) : null}
            <label className="lbl">
              Only import rows scoring at least (0 = all)
              <input className="fld" type="number" min="0" max="100" value={minScore} onChange={(e) => setMinScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
            </label>
            {err ? <div role="alert" style={{ color: '#f58a90', fontSize: 13 }}>{err}</div> : null}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="hv" onClick={close} disabled={busy} style={{ padding: '0 14px', height: 36, borderRadius: 8, color: '#b8aea8' }}>Cancel</button>
              <button className="pri" onClick={run} disabled={!file || busy || (target === 'new' && !newName.trim())}>{busy ? 'Importing…' : 'Import'}</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
