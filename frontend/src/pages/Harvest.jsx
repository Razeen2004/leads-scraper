// Harvest: run the Python lead harvester for one or many regions at once, watch each one live, and have the leads land in the workspace.
import { DCLogic, createPage } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';
import { shell } from '../shell/store.js';
import { api } from '../lib/api.js';
import { getUser } from '../lib/auth.js';

const HV = { per: 540, jobs: [], recent: [], presets: [], loaded: false, loading: false, err: '', inited: false };
const lines = (t, commas) => [...new Set(String(t || '').split(commas ? /[\n,]/ : /\n/).map((x) => x.trim()).filter(Boolean))];
const RX = { chicago: /chicago/i, houston: /houston/i, miami: /miami/i, uae: /dubai|emirates|\buae\b|abu dhabi|sharjah/i, qatar: /qatar|doha/i, australia: /australia|sydney|melbourne|brisbane|perth/i };
const SPREAD = ['North', 'South', 'East', 'West', 'Downtown'];
// Areas to search in for a place: a ready-made list when we have one, otherwise the place itself plus its compass sides.
function areasFor(loc) {
  const hit = Object.keys(RX).find((k) => RX[k].test(loc));
  const pre = hit && HV.presets.find((m) => m.id === hit);
  if (pre) return { location: pre.location, areas: pre.areas };
  const base = loc.split(',')[0].trim();
  return { location: loc, areas: [loc, ...SPREAD.map((d) => `${d} ${base}`)] };
}
function load(self, all) {
  if (HV.loading) return; HV.loading = true;
  const jobs = api.get('/harvest/jobs');
  const sg = all ? api.get('/harvest/suggest').then((r) => { HV.recent = r.recent; HV.presets = r.presets; HV.err = ''; }).catch((e) => { HV.err = e.message; }) : Promise.resolve();
  Promise.all([jobs, sg]).then(([j]) => { HV.jobs = j.jobs; }).catch((e) => sToast(self, e.message)).finally(() => {
    HV.loading = false; HV.loaded = true;
    // The first time the page opens, the form starts from the last place you searched.
    if (all && !HV.inited && HV.recent[0]) { HV.inited = true; const r = HV.recent[0]; const a = areasFor(r.location); self.setState({ loc: a.location, kw: r.keyword, areas: a.areas.join('\n') }); } else self.setState({});
  });
}
const STY = { RUNNING: ['rgba(242,104,42,.14)', '#ffae85', 'Running'], DONE: ['rgba(54,201,143,.12)', '#5fd6a8', 'Finished'], STOPPED: ['rgba(230,164,75,.12)', '#efc085', 'Stopped'], FAILED: ['rgba(240,100,107,.14)', '#f58a90', 'Failed'], QUEUED: ['rgba(184,174,168,.12)', '#b8aea8', 'Queued'] };

const PAGE = { active: 'harvest', crumb: 'Harvest',
  state: { loc: '', kw: '', areas: '', budget: 10000, queue: [], cap: '', email: 0, autoImport: true, busy: false },
  vals(self, S) {
    const set = (o) => self.setState(o);
    if (!HV.loaded && !HV.loading) setTimeout(() => load(self, true), 0);
    shell.live['/harvest'] = () => load(self, false);
    const role = (getUser() || {}).role; const can = role === 'ADMIN' || role === 'MANAGER';
    const email = Math.max(0, Math.round(Number(S.email)) || 0);
    const budget = Math.max(0, Math.round(Number(S.budget)) || 0);
    const kws = lines(S.kw, true); const areas = lines(S.areas);
    const formOk = S.loc.trim().length >= 2 && kws.length > 0 && areas.length > 0 && budget >= 100;
    const searches = kws.length * areas.length;
    const entry = () => ({ custom: { location: S.loc.trim(), keywords: kws, areas }, budget, label: `${kws.slice(0, 2).join(', ')} · ${S.loc.trim()}`, searches });
    const addToRun = () => { if (!formOk) return; set({ queue: [...S.queue, entry()], kw: '', areas: '', loc: '' }); };
    // What will start: everything queued, plus the form if it is filled in.
    const runs = [...S.queue, ...(formOk ? [entry()] : [])];
    const total = runs.reduce((n, r) => n + r.budget + email, 0);
    const cap = S.cap === '' ? null : Math.round(Number(S.cap)) || 0;
    const over = cap != null && total > cap;
    const canRun = can && runs.length > 0 && !over && !S.busy;
    const run = async () => {
      if (!canRun) return;
      if (!window.confirm(`Start ${runs.length} place${runs.length === 1 ? '' : 's'} at once?\n\n${runs.map((r) => `• ${r.label}: up to ${fmt(r.budget + email)} credits`).join('\n')}\n\nTogether: up to ${fmt(total)} of company credits. You can stop any of them at any time.`)) return;
      set({ busy: true });
      try {
        await api.post('/harvest/jobs', { runs: runs.map((r) => ({ ...(r.market ? { market: r.market } : { custom: r.custom }), budget: r.budget, contactBudget: email })), autoImport: S.autoImport, ...(cap != null ? { totalCap: cap } : {}) });
        sToast(self, `Started ${runs.length} place${runs.length === 1 ? '' : 's'}. Progress is live below.`);
        set({ queue: [], kw: '', areas: '', loc: '', busy: false }); load(self, true);
      } catch (e) { set({ busy: false }); sToast(self, e.message); }
    };
    const pickRecent = (r) => { const a = areasFor(r.location); set({ loc: a.location, kw: r.keyword, areas: a.areas.join('\n') }); };
    const jobs = HV.jobs.map((j) => {
      const st = STY[j.status] || STY.QUEUED; const pct = j.queriesTotal ? Math.min(100, Math.round(j.queriesDone / j.queriesTotal * 100)) : 0;
      return { id: j.id, name: j.label, status: j.status === 'RUNNING' && j.phase === 'emails' ? 'Finding emails' : st[2], bg: st[0], col: st[1], pct, running: j.status === 'RUNNING',
        line: `${fmt(j.queriesDone)} of ${fmt(j.queriesTotal)} searches · ${fmt(j.leads)} leads · ${fmt(j.pure)} strong`,
        credits: `${fmt(j.spent)} / ${fmt(j.budget + j.contactBudget)} credits`,
        imp: j.importedAt ? `Added to workspace: ${fmt((j.imported || {}).imported || 0)} new${(j.imported || {}).duplicates ? `, ${fmt(j.imported.duplicates)} already there` : ''} · tag ${j.tag}` : (j.status === 'RUNNING' ? `Leads are added to the workspace when it finishes, tagged ${j.tag}` : ''),
        err: j.error || (j.status !== 'RUNNING' && j.queriesDone === 0 && j.spent > 0 ? 'The cap ran out before the first batch of searches finished, so nothing was saved. A batch of 6 searches costs roughly 3,000 credits with audits; use a bigger cap.' : ''),
        canImport: j.pure > 0 || j.status === 'DONE', again: j.status !== 'RUNNING',
        when: new Date(j.startedAt || j.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
        stop: async () => { try { await api.post(`/harvest/jobs/${j.id}/stop`); sToast(self, `Stopping ${j.label}… progress is saved, you can run it again to continue`); load(self, false); } catch (e) { sToast(self, e.message); } },
        doImport: async () => { try { const r = await api.post(`/harvest/jobs/${j.id}/import`); sToast(self, `${fmt(r.imported)} new leads added${r.duplicates ? `, ${fmt(r.duplicates)} were already there` : ''}`); load(self, false); } catch (e) { sToast(self, e.message); } },
        runAgain: () => {
          if (j.custom) set({ loc: j.custom.location, kw: j.custom.keywords.join('\n'), areas: j.custom.areas.join('\n'), budget: j.budget });
          else set({ queue: [...S.queue.filter((q) => q.market !== j.market), { market: j.market, label: j.label, budget: j.budget, searches: j.queriesTotal }] });
          window.scrollTo({ top: 0, behavior: 'smooth' }); },
        remove: async () => { try { await api.del(`/harvest/jobs/${j.id}`); load(self, false); } catch (e) { sToast(self, e.message); } } };
    });
    return { loadErr: HV.err, jobs, noJobs: HV.loaded && !jobs.length, can,
      recent: HV.recent.map((r) => ({ key: `${r.query}|${r.location}`, text: `${r.keyword} · ${r.location}`, pick: () => pickRecent(r) })),
      presets: HV.presets.map((m) => ({ id: m.id, label: m.label })), preset: '',
      fillPreset: (e) => { const m = HV.presets.find((x) => x.id === e.target.value); if (m) set({ areas: m.areas.join('\n'), loc: S.loc || m.location }); },
      queue: S.queue.map((q, i) => ({ key: `${q.label}${i}`, label: q.label, sub: `${fmt(q.searches)} searches · cap ${fmt(q.budget)}`, drop: () => set({ queue: S.queue.filter((_, k) => k !== i) }) })),
      loc: S.loc, set_loc: (e) => set({ loc: e.target.value }), kw: S.kw, set_kw: (e) => set({ kw: e.target.value }), areasText: S.areas, set_areas: (e) => set({ areas: e.target.value }),
      budget: S.budget, set_budget: (e) => set({ budget: e.target.value }),
      spread: () => { const base = S.loc.split(',')[0].trim(); if (!base) return; set({ areas: lines(S.areas).concat(SPREAD.map((d) => `${d} ${base}`)).filter((x, i, a) => a.indexOf(x) === i).join('\n') }); },
      searchLine: kws.length && areas.length ? `${fmt(kws.length)} business type${kws.length === 1 ? '' : 's'} × ${fmt(areas.length)} area${areas.length === 1 ? '' : 's'} = ${fmt(searches)} searches` : 'Add at least one business type and one area',
      formOk, addToRun, hasQueue: S.queue.length > 0,
      count: runs.length, totalText: fmt(total), over, capText: cap != null ? fmt(cap) : '', canRun, runLabel: S.busy ? 'Starting…' : runs.length ? `Run ${runs.length} place${runs.length === 1 ? '' : 's'} now` : 'Fill in a place to run', runOp: canRun ? 1 : 0.45, run,
      cap: S.cap, set_cap: (e) => set({ cap: e.target.value }), email: S.email, set_email: (e) => set({ email: e.target.value }), autoImport: S.autoImport, set_autoImport: (e) => set({ autoImport: e.target.checked }) };
  } };

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 360, background: 'radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)', pointerEvents: 'none' }} />
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 760 }}>
      <h1 className="h1">Harvest</h1>
      <div className="sub" style={{ fontSize: 13.5 }}>Bulk lead collection for any place. Say what kind of business and where, and the harvester runs many searches across the area (every suburb, district or side of town you list), checks each business's website, keeps the ones worth contacting and adds them to this workspace with a tag. Add several places and they all run at once, each with its own credit cap.</div>
    </div>
    {v.loadErr ? (<div className="card" style={{ position: 'relative', padding: 16, color: '#f58a90' }}>{v.loadErr}</div>) : null}
    <section className="card" aria-label="What and where" style={{ position: 'relative', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {v.recent.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="sub" style={{ fontSize: 12 }}>Start from a recent search</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {v.recent.map((r) => (<button key={r.key} className="btn" onClick={r.pick} style={{ height: 30, fontSize: 12.5 }}>{r.text}</button>))}
          </div>
        </div>
      ) : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14 }}>
        <label className="lbl">
          Where (city, region or country)
          <input className="fld" value={v.loc} onChange={v.set_loc} placeholder="e.g. Chicago, Illinois" />
          <span className="sub" style={{ fontSize: 11.5 }}>Sent to Google Maps to focus every search.</span>
        </label>
        <label className="lbl">
          What kind of business (one per line)
          <textarea className="fld" rows={3} value={v.kw} onChange={v.set_kw} placeholder={'dentist\ndental clinic'} style={{ height: 'auto', padding: 10, resize: 'vertical' }} />
          <span className="sub" style={{ fontSize: 11.5 }}>Every type is searched in every area below.</span>
        </label>
      </div>
      <label className="lbl">
        Areas to search (one per line)
        <textarea className="fld" rows={6} value={v.areasText} onChange={v.set_areas} placeholder={'Chicago, IL\nEvanston, IL\nNaperville, IL'} style={{ height: 'auto', padding: 10, resize: 'vertical', fontFamily: 'inherit' }} />
        <span className="sub" style={{ fontSize: 11.5 }}>Maps returns about 20 businesses per search, so more areas means more leads. Filled in from your last search. Edit freely.</span>
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn" onClick={v.spread} style={{ height: 30, fontSize: 12.5 }}>Add north, south, east, west and downtown</button>
        <select className="fld" value={v.preset} onChange={v.fillPreset} aria-label="Fill the areas from a ready-made list" style={{ height: 30, width: 'auto', fontSize: 12.5 }}>
          <option value="">Fill areas from a ready-made list…</option>
          {v.presets.map((m) => (<option key={m.id} value={m.id}>{m.label}</option>))}
        </select>
        <span className="mono" style={{ fontSize: 12.5, color: '#b8aea8' }}>{v.searchLine}</span>
      </div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="lbl" style={{ width: 200 }}>
          Credit cap for this place
          <input className="fld" type="number" min="100" step="1000" value={v.budget} onChange={v.set_budget} />
        </label>
        <button className="btn" onClick={v.addToRun} disabled={!v.formOk} style={{ height: 36, opacity: v.formOk ? 1 : 0.45 }}>Add another place to this run</button>
      </div>
    </section>
    {v.hasQueue ? (
      <section className="card" aria-label="Places in this run" style={{ position: 'relative', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>Also in this run</span>
        {v.queue.map((q) => (
          <div key={q.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 10, border: '1px solid #2d2421', background: '#0e0c0b' }}>
            <span style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 13.5 }}>{q.label}</span><span className="sub" style={{ fontSize: 11.5 }}>{q.sub}</span></span>
            <button className="btn" onClick={q.drop} style={{ height: 28, fontSize: 12 }}>Remove</button>
          </div>
        ))}
      </section>
    ) : null}
    <section className="card" aria-label="Start" style={{ position: 'relative', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="lbl" style={{ width: 200 }}>
          Total cap, all places (optional)
          <input className="fld" type="number" min="100" step="1000" value={v.cap} onChange={v.set_cap} placeholder="No total cap" />
        </label>
        <label className="lbl" style={{ width: 230 }}>
          Email crawl per place (credits)
          <input className="fld" type="number" min="0" step="1000" value={v.email} onChange={v.set_email} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, height: 36 }}>
          <input type="checkbox" className="chk" checked={v.autoImport} onChange={v.set_autoImport} />
          Add leads to this workspace when finished
        </label>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <button onClick={v.run} className="pri" disabled={!v.canRun} style={{ height: 38, padding: '0 18px', borderRadius: 8, fontSize: 13.5, fontWeight: 500, opacity: v.runOp }}>{v.runLabel}</button>
        <span className="mono" style={{ fontSize: 12.5, color: v.over ? '#f58a90' : '#b8aea8' }}>
          {v.count ? `Up to ${v.totalText} credits` : ''}{v.over ? ` · over your total cap of ${v.capText}` : ''}
        </span>
        {!v.can ? (<span className="sub" style={{ fontSize: 12.5 }}>Only administrators and managers can start a harvest.</span>) : null}
      </div>
      <span className="sub" style={{ fontSize: 12 }}>Caps are hard stops. Work is saved a batch at a time (6 searches, roughly 3,000 credits with audits), so a cap below that stops before anything is saved. Searches you ran before are cached and cost nothing again, and the daily credit limit on the API Usage page still applies.</span>
    </section>
    <section aria-label="Harvest runs" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontSize: 14, fontWeight: 500 }}>Runs</span>
      {(v.jobs || []).map((j) => (
        <div key={j.id} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{j.name}</span>
              <span className="pill" style={{ background: j.bg, color: j.col }}><span className="dot" style={{ background: j.col }} />{j.status}</span>
              <span className="sub" style={{ fontSize: 11.5 }}>{j.when}</span>
            </span>
            <span style={{ display: 'flex', gap: 6 }}>
              {j.running ? (<button className="btn" onClick={j.stop} style={{ height: 30, fontSize: 12.5, color: '#f58a90' }}>Stop</button>) : null}
              {j.canImport ? (<button className="btn" onClick={j.doImport} style={{ height: 30, fontSize: 12.5 }}>Add leads to workspace</button>) : null}
              {j.again ? (<button className="btn" onClick={j.runAgain} style={{ height: 30, fontSize: 12.5 }}>Run again</button>) : null}
              {j.again ? (<button className="btn" onClick={j.remove} style={{ height: 30, fontSize: 12.5 }}>Remove</button>) : null}
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: '#211b19', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${j.pct}%`, background: j.col, transition: 'width .6s' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 12.5 }}>{j.line}</span>
            <span className="mono" style={{ fontSize: 12.5, color: '#ffae85' }}>{j.credits}</span>
          </div>
          {j.imp ? (<span className="sub" style={{ fontSize: 12 }}>{j.imp}</span>) : null}
          {j.err ? (<span style={{ fontSize: 12, color: '#f58a90' }}>{j.err}</span>) : null}
        </div>
      ))}
      {v.noJobs ? (<div className="sub" style={{ padding: '16px 4px' }}>Nothing has been harvested from here yet. Pick regions above and press Run.</div>) : null}
    </section>
  </>
);

export default createPage(Component, renderMain, () => null);
