// Generated from design/templates/03-leads.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { CountryOptions } from '../lib/countries.jsx';
import { Fragment, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { shell } from '../shell/store.js';
import { addToCollection } from '../lib/collections.js';
import { toRow } from '../lib/leadRows.js';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, scSty, hCol, sToast, sMenu, rowMenuVals, rowMenuOpener, drawerVals, fmt, TINTS, ROWS, STATUS_STY, pageComponent } from '../shell/shared.js';

const LAST={id:null};
const SAVEDS={list:[],loaded:false};
const PAGE={active:'leads',crumb:'Lead Generation',
 state:{stag:'',tagF:'',newest:false,q:'Dental practices',country:'Any country',city:'',radius:'25 km',max:300,srcPlaces:true,srcDir:true,srcSocial:false,minScore:0,adSig:'Any',needSite:true,applied:null,running:false,prog:0,view:'All results',rq:'',sortKey:'score',sortDir:'desc',page:0,picked:{},drawer:null,dTab:'Overview',assigned:{},qualified:{}},
 vals(self,S){ if(!self._lq){ self._lq=1; const lid=new URLSearchParams(window.location.search).get('lead'); if(lid){ const open=()=>setTimeout(()=>self.setState({drawer:lid,dTab:'Overview'}),0); if(ROWS.find(r=>r.id===lid)) open(); else api.get('/leads/'+lid).then(r=>{ PD.extra=toRow(r.lead||r); ROWS.push(PD.extra); open(); }).catch(()=>{}); } } const set=(o)=>self.setState(o);
  if(!SAVEDS.loaded){ SAVEDS.loaded=true; api.get('/searches').then(r=>{ SAVEDS.list=r.searches.filter(x=>x.saved); }).catch(()=>{}).finally(()=>self.setState({})); }
  const A=S.applied||{q:'',country:'Any country',city:'',minScore:0,adSig:'Any',needSite:false};
  const key=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:(e.target.type==='checkbox'?e.target.checked:(e.target.type==='range'?Number(e.target.value):e.target.value))})});
  const est=Math.ceil(Number(S.max||0)/20)*10; /* Google Maps pages: 10 credits per 20 places */
  // The server filters, sorts and pages (a workspace can hold thousands of leads); this page only ever holds one page of rows.
  const p={q:S.rq.trim(),v:VKEY[S.view],sortKey:S.sortKey,sortDir:S.sortDir,page:S.page,minScore:A.minScore||0,tag:S.tagF,newest:S.newest};
  const sg=JSON.stringify(p);
  shell.live['/leads']=()=>{ PD.sig=''; self.setState({}); };
  if(PD.sig!==sg&&PD.pending!==sg){ PD.pending=sg; fetchPage(p).catch(e=>sToast(self,e.message)).finally(()=>{ if(PD.pending===sg) PD.pending=null; self.setState({}); }); }
  const views=Object.keys(VKEY).map(v=>({label:v,n:PD.counts[VKEY[v]],on:S.view===v,bg:S.view===v?'#3a2418':'transparent',col:S.view===v?'#f7f3f0':'#9a8f88',pick:()=>set({view:v,page:0})}));
  const total=PD.total, pages=Math.max(1,Math.ceil(total/PS)), pg=Math.min(S.page,pages-1); const slice=PD.rows;
  const fld0=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:e.target.value})});
  const sortBy=(k)=>()=>set({sortKey:k,sortDir:S.sortKey===k&&S.sortDir==='desc'?'asc':'desc',page:0});
  if(PD.rows.length&&!PD.rows.every(r=>ROWS.includes(r))){ ROWS.length=0; ROWS.push(...PD.rows); if(PD.extra) ROWS.push(PD.extra); } // other screens reuse this shared list
  const tableRows=slice.map((r,si)=>{ const i=pg*PS+si; const tt=TINTS[i%TINTS.length]; const sc=scSty(r.score); const status=S.qualified[r.id]?'Qualified':r.status; const ss=STATUS_STY[status];
   return {name:r.name,domain:r.domain,city:r.city,country:r.country,cc:({'United Kingdom':'UK','United States':'US','United Arab Emirates':'UAE'}[r.country]||r.country),industry:r.industry,health:r.health,hCol:hCol(r.health),ad:r.ad,adSub:r.adSub,adCol:r.adOn?'#f7f3f0':'#9a8f88',score:r.score,scBg:sc[0],scCol:sc[1],scBd:sc[2],status:status,stBg:ss[0],stCol:ss[1],ini:iniOf(r.name),tintBg:tt[0],tintCol:tt[1],tintBd:tt[2],sel:!!S.picked[r.id],
    toggle:()=>set({picked:Object.assign({},S.picked,{[r.id]:!S.picked[r.id]})}),open:()=>set({drawer:r.id,dTab:'Overview',menu:null}),menu:rowMenuOpener(self,S,r.id)}; });
  const selIds=Object.keys(S.picked).filter(k=>S.picked[k]); const allSel=slice.length>0&&slice.every(r=>S.picked[r.id]);
  const run=async()=>{ if(S.running) return;
   const loc=[S.city.trim(),S.country!=='Any country'?S.country:''].filter(Boolean).join(', ');
   if(S.q.trim().length<2||loc.length<2){ sToast(self,'Enter an industry and a city or country'); return; }
   set({running:true,prog:0,stage:'Starting'});
   try{
    const { search }=await api.post('/searches',{query:S.q.trim(),location:loc,maxResults:Number(S.max),budget:est,...(S.stag.trim()?{tag:S.stag.trim()}:{})});
    LAST.id=search.id; SAVEDS.loaded=false;
    let s2=search; const t0=Date.now();
    while(s2.status==='QUEUED'||s2.status==='RUNNING'){
     await new Promise(r=>setTimeout(r,1500));
     s2=(await api.get('/searches/'+search.id)).search;
     self.setState({prog:Math.min(95,Math.round(s2.found/Math.max(1,S.max)*100)),stage:s2.found+' leads found · '+s2.spent+' credits used'});
     if(Date.now()-t0>30*60*1000) break;
    }
    await reloadRows();
    self.setState({running:false,prog:0,applied:{q:'',country:'Any country',city:'',minScore:S.minScore,adSig:'Any',needSite:S.needSite},page:0,view:'All results'});
    sToast(self,s2.status==='DONE'?(s2.found+' leads found'+(s2.error?' · '+s2.error:'')):(s2.error||'Search '+s2.status.toLowerCase()));
   }catch(e){ self.setState({running:false,prog:0}); sToast(self,e.message); }
  };
  const dv=drawerVals(self,S);
  return Object.assign({},fld0('stag'),{tagOpts:PD.tags.map(t=>({tag:t.tag,n:t.leads})),tagF:S.tagF,set_tagF:(e)=>set({tagF:e.target.value,page:0}),newest:S.newest,toggleNewest:()=>set({newest:!S.newest,page:0}),newestBg:S.newest?'#3a2418':'transparent',newestCol:S.newest?'#f7f3f0':'#9a8f88'},{views:views,rq:S.rq,set_rq:(e)=>set({rq:e.target.value,page:0})},key('q'),key('country'),key('city'),key('radius'),key('max'),key('srcPlaces'),key('srcDir'),key('srcSocial'),key('minScore'),key('adSig'),key('needSite'),{
   maxN:fmt(S.max),est:fmt(est),estPct:(est/100000*100).toFixed(1)+'%',running:S.running,prog:S.prog,stage:S.stage||'Starting',runLabel:S.running?'Running…':'Run search',runSearch:run,
   saveSearch:async()=>{ if(!LAST.id){ sToast(self,'Run a search first, then save it'); return; } try{ await api.patch('/searches/'+LAST.id,{saved:true}); SAVEDS.loaded=false; sToast(self,'Search saved'); self.setState({}); }catch(e){ sToast(self,e.message); } },
   resetCfg:()=>set({q:'',country:'Any country',city:'',radius:'25 km',max:300,minScore:0,adSig:'Any',needSite:true,applied:null,page:0}),
   menuExport:sMenu(self,'export'),exportOpen:S.menu==='export',exportItems:[
    {label:'This view'+(total?' ('+fmt(total)+' leads)':''),ext:'CSV',go:()=>{ set({menu:null}); const u=new URLSearchParams(); if(p.q) u.set('q',p.q); if(p.v!=='all') u.set('view',p.v); if(p.minScore) u.set('minScore',String(p.minScore)); window.location.assign('/api/leads/export.csv?'+u); }},
    {label:'Every lead in this workspace',ext:'CSV',go:()=>{ set({menu:null}); window.location.assign('/api/leads/export.csv'); }}],
   menuSaved:sMenu(self,'saved'),savedOpen:S.menu==='saved',savedList:SAVEDS.list.map(x=>({name:x.name,meta:x.location+' · '+x.found+' leads',pick:()=>{ const parts=x.location.split(',').map(t=>t.trim()); set({q:x.query,city:parts[0]||'',country:parts[1]||'Any country',menu:null}); sToast(self,'Loaded “'+x.name+'”'); }})),rows:tableRows,empty:total===0,
   sortBusiness:sortBy('business'),sortHealth:noop,sortScore:sortBy('score'),allSel:allSel,toggleAll:()=>{ const o=Object.assign({},S.picked); slice.forEach(r=>{o[r.id]=!allSel}); set({picked:o}); },
   anySel:selIds.length>0,selCount:selIds.length,clearSel:()=>set({picked:{}}),bulkAudit:async()=>{ if(S.bulkBusy||!selIds.length) return; if(!window.confirm('Audit '+selIds.length+' selected lead'+(selIds.length===1?'':'s')+'? Leads without a website are skipped. This costs up to '+selIds.length*10+' credits (cached audits are free).')) return; set({bulkBusy:true}); let ok=0,skip=0,err=''; for(const id of selIds){ try{ await api.post('/leads/'+id+'/audit',{}); ok++; }catch(e){ if(/no website/i.test(e.message)) skip++; else { err=e.message; break; } } } PD.sig=''; set({bulkBusy:false,picked:{}}); sToast(self,ok+' audited'+(skip?', '+skip+' skipped (no website)':'')+(err?'. Stopped: '+err:'')); },bulkCollection:async()=>{ try{ const m=await addToCollection(selIds); if(m){ set({picked:{}}); sToast(self,m); } }catch(e){ sToast(self,e.message); } },bulkExport:()=>{ window.location.assign('/api/leads/export.csv?ids='+encodeURIComponent(selIds.join(','))); },
   rangeLabel:total?((pg*PS+1)+'–'+Math.min(total,pg*PS+PS)+' of '+total+' leads'):'0 leads',prevOp:pg>0?1:0.35,nextOp:pg<pages-1?1:0.35,prev:()=>pg>0&&set({page:pg-1}),next:()=>pg<pages-1&&set({page:pg+1})
  },rowMenuVals(self,S),dv,{drawerCollection:async()=>{ try{ const m=await addToCollection([S.drawer]); if(m) sToast(self,m); }catch(e){ sToast(self,e.message); } },drawerQualify:()=>{ dv.drawerQualify(); if(S.drawer) api.patch('/leads/'+S.drawer,{status:'QUALIFIED'}).catch(e=>sToast(self,e.message)); },
   openAudit:async()=>{ const id=S.drawer; if(!id) return; sToast(self,'Audit started (10 credits, free if cached)'); try{ const {lead}=await api.post('/leads/'+id+'/audit'); const i=ROWS.findIndex(r=>r.id===id); if(i>=0){ ROWS[i]=toRow(lead); const j=PD.rows.findIndex(r=>r.id===id); if(j>=0) PD.rows[j]=ROWS[i]; } self.setState({}); sToast(self,'Audit complete'); }catch(e){ sToast(self,e.message); } }}); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">Lead Generation</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Discover local businesses, then rank them by website weakness and advertising signals.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <div style={{ position: "relative" }}>
          <button onClick={v.menuSaved} aria-haspopup="menu" className="btn">
            <svg
              className="i"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-bookmark" />
            </svg>
            {" Saved searches "}
            <svg
              className="i"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-chevron-down" />
            </svg>
          </button>
          {v.savedOpen ? (
            <div
              className="menu"
              role="menu"
              style={{ position: "absolute", right: "0", top: "40px", width: "300px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 16px 40px rgba(0,0,0,.55)" }}
            >
              <div className="sec" style={{ padding: "6px 8px" }}>SAVED SEARCHES</div>
              {(v.savedList || []).map((s, i1) => (
                <button
                  key={i1}
                  role="menuitem"
                  onClick={s.pick}
                  className="mi"
                  style={{ width: "100%", display: "flex", flexDirection: "column", gap: "1px", padding: "8px 10px", borderRadius: "7px" }}
                >
                  <span style={{ fontSize: "13px", color: "#f7f3f0" }}>{s.name}</span>
                  <span className="sub" style={{ fontSize: "11.5px" }}>{s.meta}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button onClick={() => shell.set({ importOpen: true })} className="btn">Import CSV</button>
        <div style={{ position: "relative" }}>
          <button onClick={v.menuExport} aria-haspopup="menu" className="btn">
            <svg
              className="i"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-download" />
            </svg>
            {" Export "}
            <svg
              className="i"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-chevron-down" />
            </svg>
          </button>
          {v.exportOpen ? (
            <div
              className="menu"
              role="menu"
              style={{ position: "absolute", right: "0", top: "40px", width: "260px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 16px 40px rgba(0,0,0,.55)" }}
            >
              {(v.exportItems || []).map((e, i1) => (
                <button
                  key={i1}
                  role="menuitem"
                  onClick={e.go}
                  className="mi"
                  style={{ width: "100%", display: "flex", justifyContent: "space-between", padding: "8px 10px", borderRadius: "7px", fontSize: "13px", color: "#b8aea8" }}
                >
                  <span>{e.label}</span>
                  <span className="mono" style={{ fontSize: "11px", color: "#9a8f88" }}>{e.ext}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
    <div style={{ position: "relative", display: "flex", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <section
        className="card cfg"
        aria-label="Search configuration"
        style={{ flex: "0 0 296px", maxWidth: "100%", padding: "18px", display: "flex", flexDirection: "column", gap: "16px" }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 className="h2">Search configuration</h2>
          <button onClick={v.resetCfg} className="ln" style={{ fontSize: "12.5px", color: "#9a8f88" }}>Reset</button>
        </div>
        <label className="lbl">
          Industry or keyword
          <input className="fld" value={v.q} onChange={v.set_q} placeholder="e.g. dental practices" />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <label className="lbl">
            Country
            <span className="sw">
              <select className="fld" value={v.country} onChange={v.set_country}>
                <CountryOptions any="Any country" />
              </select>
              <span className="swi">
                <svg
                  className="i"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-chevron-down" />
                </svg>
              </span>
            </span>
          </label>
          <label className="lbl">
            City or region
            <input className="fld" value={v.city} onChange={v.set_city} placeholder="Any" />
          </label>
        </div>
        <label className="lbl">
          Search radius
          <span className="sw">
            <select className="fld" value={v.radius} onChange={v.set_radius}>
              <option>10 km</option>
              <option>25 km</option>
              <option>50 km</option>
              <option>100 km</option>
            </select>
            <span className="swi">
              <svg
                className="i"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-chevron-down" />
              </svg>
            </span>
          </span>
        </label>
        <div className="lbl">
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Maximum results</span>
            <span className="mono" style={{ color: "#f7f3f0" }}>{v.maxN}</span>
          </span>
          <input type="range" min="50" max="10000" step="50" value={v.max} onChange={v.set_max} aria-label="Maximum results" />
        </div>
        <label className="lbl">
          Tag for these leads
          <input className="fld" value={v.stag} onChange={v.set_stag} placeholder="e.g. chicago-dental" />
        </label>
        <div style={{ height: "1px", background: "#211b19" }} />
        <div className="sec">DATA SOURCES</div>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "13px" }}>Places index</span>
            <span className="sub" style={{ fontSize: "12px" }}>Verified listings and maps</span>
          </span>
          <input type="checkbox" className="tg" aria-label="Places index" checked={v.srcPlaces} onChange={v.set_srcPlaces} />
        </label>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "13px" }}>Business directories</span>
            <span className="sub" style={{ fontSize: "12px" }}>Registries and trade lists</span>
          </span>
          <input type="checkbox" className="tg" aria-label="Business directories" checked={v.srcDir} onChange={v.set_srcDir} />
        </label>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "13px" }}>Social profiles</span>
            <span className="sub" style={{ fontSize: "12px" }}>Public pages linked from sites</span>
          </span>
          <input type="checkbox" className="tg" aria-label="Social profiles" checked={v.srcSocial} onChange={v.set_srcSocial} />
        </label>
        <div style={{ height: "1px", background: "#211b19" }} />
        <div className="sec">FILTERS</div>
        <div className="lbl">
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Minimum lead score</span>
            <span className="mono" style={{ color: "#f7f3f0" }}>{v.minScore}</span>
          </span>
          <input
            type="range"
            min="0"
            max="90"
            step="5"
            value={v.minScore}
            onChange={v.set_minScore}
            aria-label="Minimum lead score"
          />
        </div>
        <label className="lbl">
          Advertising signal
          <span className="sw">
            <select className="fld" value={v.adSig} onChange={v.set_adSig}>
              <option>Any</option>
              <option>Active advertisers</option>
              <option>No advertising observed</option>
            </select>
            <span className="swi">
              <svg
                className="i"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-chevron-down" />
              </svg>
            </span>
          </span>
        </label>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "13px" }}>Website required</span>
            <span className="sub" style={{ fontSize: "12px" }}>Skip businesses with no site</span>
          </span>
          <input type="checkbox" className="tg" aria-label="Website required" checked={v.needSite} onChange={v.set_needSite} />
        </label>
        <div style={{ padding: "12px 13px", borderRadius: "10px", background: "#0e0c0b", border: "1px solid #211b19" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: "12.5px", color: "#b8aea8" }}>Estimated cost</span>
            <span className="mono" style={{ fontSize: "18px", fontWeight: "500" }}>
              {v.est}{" "}
              <span style={{ fontSize: "12px", color: "#9a8f88", fontWeight: "400" }}>credits</span>
            </span>
          </div>
          <div className="mono" style={{ fontSize: "11.5px", color: "#9a8f88", marginTop: "4px" }}>{"Hard cap for this search · "}{v.estPct}{" of the 100,000 daily limit"}</div>
        </div>
        {v.running ? (
          <div role="status" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px" }}>
              <span style={{ color: "#b8aea8" }}>{v.stage}</span>
              <span className="mono">{v.prog}%</span>
            </div>
            <div style={{ height: "4px", borderRadius: "3px", background: "#211b19", overflow: "hidden" }}>
              <div style={{ width: `${v.prog}%`, height: "100%", background: "linear-gradient(90deg,#f2682a,#ff9a66)", transition: "width .25s" }} />
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            onClick={v.runSearch}
            className="pri"
            style={{ flex: "1", height: "38px", borderRadius: "8px", fontSize: "13.5px", fontWeight: "500", display: "flex", alignItems: "center", justifyContent: "center", gap: "7px", textAlign: "center" }}
          >
            <svg
              className="i"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-search" />
            </svg>
            {" "}{v.runLabel}
          </button>
          <button onClick={v.saveSearch} className="btn" style={{ height: "38px" }}>
            <svg
              className="i"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-bookmark-plus" />
            </svg>
            {" Save"}
          </button>
        </div>
      </section>
      <section className="card" aria-label="Results" style={{ flex: "1 1 640px", minWidth: "0", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", padding: "14px 16px" }}>
          <div className="seg" role="tablist">
            {(v.views || []).map((vv, i1) => (
              <button key={i1} role="tab" aria-selected={vv.on} onClick={vv.pick} style={{ background: vv.bg, color: vv.col }}>
                {vv.label}{" "}
                <span className="mono" style={{ fontSize: "11px", opacity: ".7" }}>{vv.n}</span>
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <select className="fld" value={v.tagF} onChange={v.set_tagF} aria-label="Filter by tag" style={{ height: "34px", width: "auto" }}>
              <option value="">All tags</option>
              {(v.tagOpts || []).map((t) => (<option key={t.tag} value={t.tag}>{t.tag} ({t.n})</option>))}
            </select>
            <button onClick={v.toggleNewest} aria-pressed={v.newest} className="btn" style={{ height: "34px", background: v.newestBg, color: v.newestCol }}>Newest first</button>
            <label style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <span style={{ position: "absolute", left: "10px", color: "#9a8f88", display: "flex" }}>
                <svg
                  className="i"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-search" />
                </svg>
              </span>
              <input
                className="fld"
                value={v.rq}
                onChange={v.set_rq}
                placeholder="Filter results"
                aria-label="Filter results"
                style={{ width: "220px", height: "32px", paddingLeft: "30px" }}
              />
            </label>
          </div>
        </div>
        {v.anySel ? (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", padding: "8px 16px", background: "#1a110c", borderTop: "1px solid #33200f", borderBottom: "1px solid #33200f" }}>
            <span className="mono" style={{ fontSize: "12.5px", color: "#ffbe9c" }}>{v.selCount}{" selected"}</span>
            <button onClick={v.bulkAudit} className="btn" style={{ height: "28px", fontSize: "12.5px" }}>Run audit</button>
            <button onClick={v.bulkCollection} className="btn" style={{ height: "28px", fontSize: "12.5px" }}>Add to collection</button>
            <button onClick={v.bulkExport} className="btn" style={{ height: "28px", fontSize: "12.5px" }}>Export selected</button>
            <button
              aria-label="Clear selection"
              onClick={v.clearSel}
              className="ib"
              style={{ borderColor: "transparent", background: "none" }}
            >
              <svg
                className="i"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-x" />
              </svg>
            </button>
          </div>
        ) : null}
        <div className="ovf" style={{ borderTop: "1px solid #2d2421" }}>
          <table className="t" style={{ minWidth: "700px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "4%" }}>
                  <input type="checkbox" className="chk" aria-label="Select all" checked={v.allSel} onChange={v.toggleAll} />
                </th>
                <th scope="col" style={{ width: "29%" }}>
                  <button
                    onClick={v.sortBusiness}
                    className="ln"
                    style={{ display: "flex", alignItems: "center", gap: "5px", color: "inherit", font: "inherit" }}
                  >
                    {"Business "}
                    <svg
                      className="i"
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <use href="#i-arrow-up-down" />
                    </svg>
                  </button>
                </th>
                <th scope="col" style={{ width: "15%" }}>Location</th>
                <th scope="col" style={{ width: "13%" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>Website health</span>
                </th>
                <th scope="col" style={{ width: "14%" }}>Advertising</th>
                <th scope="col" style={{ width: "9%" }}>
                  <button
                    onClick={v.sortScore}
                    className="ln"
                    style={{ display: "flex", alignItems: "center", gap: "5px", color: "inherit", font: "inherit" }}
                  >
                    {"Score "}
                    <svg
                      className="i"
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <use href="#i-arrow-up-down" />
                    </svg>
                  </button>
                </th>
                <th scope="col" style={{ width: "12%" }}>Status</th>
                <th scope="col" style={{ width: "5%" }}>
                  <br />
                </th>
              </tr>
            </thead>
            <tbody>
              {(v.rows || []).map((r, i1) => (
                <tr key={i1} className="trh">
                  <td>
                    <input type="checkbox" className="chk" aria-label={`Select ${r.name}`} checked={r.sel} onChange={r.toggle} />
                  </td>
                  <td>
                    <button
                      onClick={r.open}
                      style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: "0", textAlign: "left" }}
                    >
                      <span style={{ width: "30px", height: "30px", borderRadius: "8px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11.5px", fontWeight: "600", background: r.tintBg, color: r.tintCol, border: `1px solid ${r.tintBd}` }}>
                        {r.ini}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: "0" }}>
                        <span style={{ fontSize: "13.5px", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {r.name}
                        </span>
                        <span
                          className="mono"
                          style={{ fontSize: "11.5px", color: "#ff9a66", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                        >
                          {r.domain}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td>
                    <span style={{ display: "flex", flexDirection: "column", whiteSpace: "nowrap" }}>
                      <span>{r.city}</span>
                      <span className="sub" style={{ fontSize: "11.5px" }}>{r.cc}</span>
                    </span>
                  </td>
                  <td>
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className="mono" style={{ minWidth: "22px", color: r.hCol, whiteSpace: "nowrap", fontSize: r.health == null ? "11px" : undefined }}>{r.health ?? (r.domain === 'No website' ? 'No site' : 'Not audited')}</span>
                      <span style={{ width: "46px", height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
                        <span style={{ display: "block", width: `${r.health ?? 0}%`, height: "100%", background: r.hCol }} />
                      </span>
                    </span>
                  </td>
                  <td>
                    <span style={{ display: "flex", flexDirection: "column", whiteSpace: "nowrap" }}>
                      <span style={{ color: r.adCol }}>{r.ad}</span>
                      <span className="sub" style={{ fontSize: "11.5px" }}>{r.adSub}</span>
                    </span>
                  </td>
                  <td>
                    <span
                      className="mono pill"
                      style={{ background: r.scBg, color: r.scCol, border: `1px solid ${r.scBd}`, fontWeight: "500" }}
                    >
                      {r.score}
                    </span>
                  </td>
                  <td>
                    <span className="pill" style={{ background: r.stBg, color: r.stCol }}>
                      <span className="dot" style={{ background: r.stCol }} />
                      {r.status}
                    </span>
                  </td>
                  <td>
                    <button
                      aria-label="Row actions"
                      onClick={r.menu}
                      aria-haspopup="menu"
                      className="ib"
                      style={{ borderColor: "transparent", background: "none" }}
                    >
                      <svg
                        className="i"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <use href="#i-more" />
                      </svg>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {v.empty ? (
            <div style={{ padding: "48px 20px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <span style={{ color: "#46372f", display: "flex" }}>
                <svg
                  className="i"
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-search" />
                </svg>
              </span>
              <div style={{ fontSize: "14px" }}>No businesses match these filters</div>
              <div className="sub">Lower the minimum score or widen the advertising signal.</div>
              <button onClick={v.resetCfg} className="btn" style={{ marginTop: "6px" }}>Reset filters</button>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderTop: "1px solid #2d2421" }}>
          <span className="mono sub">{v.rangeLabel}</span>
          <div style={{ display: "flex", gap: "6px" }}>
            <button aria-label="Previous page" onClick={v.prev} className="ib" style={{ opacity: v.prevOp }}>
              <svg
                className="i"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-chevron-left" />
              </svg>
            </button>
            <button aria-label="Next page" onClick={v.next} className="ib" style={{ opacity: v.nextOp }}>
              <svg
                className="i"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-chevron-right" />
              </svg>
            </button>
          </div>
        </div>
      </section>
    </div>
  </>
);

const renderOverlays = (v) => (
  <>
    {v.rowMenuOpen ? (
      <div
        className="menu"
        role="menu"
        style={{ position: "fixed", left: `${v.rowPos.x}px`, top: `${v.rowPos.y}px`, width: "188px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 16px 40px rgba(0,0,0,.6)" }}
      >
        {(v.rowActions || []).map((a, i1) => (
          <button
            key={i1}
            role="menuitem"
            onClick={a.go}
            className="mi"
            style={{ width: "100%", padding: "8px 10px", borderRadius: "7px", fontSize: "13px", color: a.col }}
          >
            {a.label}
          </button>
        ))}
      </div>
    ) : null}
    {v.drawerOpen ? (
      <>
        <div
          onClick={v.closeDrawer}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.55)", zIndex: "70", animation: "fd .2s ease-out" }}
        />
        <aside
          role="dialog"
          aria-label="Lead details"
          aria-modal="true"
          style={{ position: "fixed", top: "0", right: "0", bottom: "0", width: "min(500px,100vw)", background: "#0e0c0b", borderLeft: "1px solid #352a26", zIndex: "80", display: "flex", flexDirection: "column", animation: "sl .24s cubic-bezier(.2,.7,.2,1)", boxShadow: "-24px 0 60px rgba(0,0,0,.5)" }}
        >
          <div style={{ position: "absolute", inset: "0 0 auto 0", height: "180px", background: "radial-gradient(80% 100% at 100% 0%,rgba(242,104,42,.12),transparent 70%)", pointerEvents: "none" }} />
          <div style={{ position: "relative", padding: "18px 20px 0", display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
              <span style={{ width: "42px", height: "42px", borderRadius: "10px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "15px", fontWeight: "600", background: v.d.tintBg, color: v.d.tintCol, border: `1px solid ${v.d.tintBd}` }}>
                {v.d.ini}
              </span>
              <div style={{ flex: "1", minWidth: "0" }}>
                <div style={{ fontSize: "17px", fontWeight: "500", letterSpacing: "-.015em" }}>{v.d.name}</div>
                <div className="mono" style={{ fontSize: "12px", color: "#ff9a66" }}>{v.d.domain}</div>
              </div>
              <button
                aria-label="Close details"
                onClick={v.closeDrawer}
                className="hv"
                style={{ width: "30px", height: "30px", borderRadius: "7px", border: "1px solid #2d2421", display: "flex", alignItems: "center", justifyContent: "center", color: "#b8aea8" }}
              >
                <svg
                  className="i"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-x" />
                </svg>
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "14px", padding: "12px 14px", borderRadius: "10px", background: "#141010", border: "1px solid #2d2421" }}>
              <div style={{ position: "relative", width: "56px", height: "56px", flex: "none" }}>
                <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
                  <circle cx="28" cy="28" r="23" fill="none" stroke="#211b19" strokeWidth="4" />
                  <circle
                    cx="28"
                    cy="28"
                    r="23"
                    fill="none"
                    stroke={v.d.scCol}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={`${v.d.dash} 145`}
                    transform="rotate(-90 28 28)"
                  />
                </svg>
                <span
                  className="mono"
                  style={{ position: "absolute", inset: "0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", fontWeight: "500" }}
                >
                  {v.d.score}
                </span>
              </div>
              <div style={{ flex: "1" }}>
                <div style={{ fontSize: "13.5px", fontWeight: "500" }}>{"Lead score · "}{v.d.tier}</div>
                <div style={{ fontSize: "12.5px", color: "#9a8f88" }}>{v.d.blurb}</div>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", height: "22px", padding: "0 8px", borderRadius: "11px", fontSize: "12px", background: v.d.stBg, color: v.d.stCol }}>
                <span style={{ width: "5px", height: "5px", borderRadius: "50%", background: v.d.stCol }} />
                {v.d.status}
              </span>
            </div>
            <div role="tablist" style={{ display: "flex", gap: "2px", borderBottom: "1px solid #2d2421" }}>
              {(v.dTabs || []).map((t, i1) => (
                <button
                  key={i1}
                  role="tab"
                  aria-selected={t.on}
                  onClick={t.pick}
                  style={{ padding: "9px 12px", fontSize: "13px", color: t.col, borderBottom: `2px solid ${t.bd}`, marginBottom: "-1px" }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div style={{ position: "relative", flex: "1", overflowY: "auto", padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: "18px" }}>
            {v.tabOverview ? (
              <>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>BUSINESS</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1px", background: "#211b19", border: "1px solid #211b19", borderRadius: "9px", overflow: "hidden" }}>
                    <div style={{ background: "#141010", padding: "10px 12px" }}>
                      <div style={{ fontSize: "11.5px", color: "#9a8f88" }}>Industry</div>
                      <div style={{ fontSize: "13px" }}>{v.d.industry}</div>
                    </div>
                    <div style={{ background: "#141010", padding: "10px 12px" }}>
                      <div style={{ fontSize: "11.5px", color: "#9a8f88" }}>Location</div>
                      <div style={{ fontSize: "13px" }}>{v.d.city}{", "}{v.d.country}</div>
                    </div>
                    <div style={{ background: "#141010", padding: "10px 12px" }}>
                      <div style={{ fontSize: "11.5px", color: "#9a8f88" }}>Team size (est.)</div>
                      <div style={{ fontSize: "13px" }}>{v.d.size}</div>
                    </div>
                    <div style={{ background: "#141010", padding: "10px 12px" }}>
                      <div style={{ fontSize: "11.5px", color: "#9a8f88" }}>Source</div>
                      <div style={{ fontSize: "13px" }}>Google Places · 14 Dec</div>
                    </div>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>CONTACT</div>
                  <div style={{ display: "flex", flexDirection: "column", border: "1px solid #211b19", borderRadius: "9px", overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", background: "#141010", borderBottom: "1px solid #211b19" }}>
                      <span style={{ color: "#9a8f88", display: "flex" }}>
                        <svg
                          className="i"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <use href="#i-mail" />
                        </svg>
                      </span>
                      <span className="mono" style={{ flex: "1", fontSize: "12.5px" }}>{v.d.email}</span>
                      <span style={{ fontSize: "11.5px", color: "#36C98F" }}>Published on site</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", background: "#141010", borderBottom: "1px solid #211b19" }}>
                      <span style={{ color: "#9a8f88", display: "flex" }}>
                        <svg
                          className="i"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <use href="#i-phone" />
                        </svg>
                      </span>
                      <span className="mono" style={{ flex: "1", fontSize: "12.5px" }}>{v.d.phone}</span>
                      <span style={{ fontSize: "11.5px", color: "#36C98F" }}>Listed</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px", background: "#141010" }}>
                      <span style={{ color: "#9a8f88", display: "flex" }}>
                        <svg
                          className="i"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <use href="#i-globe" />
                        </svg>
                      </span>
                      <span className="mono" style={{ flex: "1", fontSize: "12.5px" }}>{v.d.domain === 'No website' ? 'No website found' : 'https://' + v.d.domain}</span>
                      {v.d.domain === 'No website' ? null : <span style={{ fontSize: "11.5px", color: "#9a8f88" }}>{"HTTPS "}{v.d.https}</span>}
                    </div>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>WHY THIS SCORE</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {(v.d.factors || []).map((f, i1) => (
                      <div key={i1} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                          <span style={{ color: "#b8aea8" }}>{f.label}</span>
                          <span className="mono" style={{ color: "#ff9a66" }}>+{f.pts}</span>
                        </div>
                        <div style={{ height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${f.w}%`, background: "#f2682a", borderRadius: "2px" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>RECOMMENDED SERVICES</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {(v.d.services || []).map((s, i1) => (
                      <div
                        key={i1}
                        style={{ padding: "10px 12px", borderRadius: "9px", background: "#141010", border: "1px solid #211b19" }}
                      >
                        <div style={{ fontSize: "13px", fontWeight: "500" }}>{s.t}</div>
                        <div style={{ fontSize: "12.5px", color: "#9a8f88", marginTop: "2px" }}>{s.d}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>ASSIGNED TO</div>
                  <div style={{ position: "relative" }}>
                    <button
                      onClick={v.menuAssign}
                      aria-haspopup="menu"
                      className="hv"
                      style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "8px 10px", borderRadius: "9px", border: "1px solid #2d2421", background: "#141010" }}
                    >
                      <span style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#231812", border: "1px solid #46372f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "600", color: "#ffe0cf" }}>
                        {v.d.asgIni}
                      </span>
                      <span style={{ flex: "1", fontSize: "13px" }}>{v.d.asg}</span>
                      <span style={{ color: "#9a8f88", display: "flex" }}>
                        <svg
                          className="i"
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <use href="#i-chevron-down" />
                        </svg>
                      </span>
                    </button>
                    {v.assignOpen ? (
                      <div
                        className="menu"
                        role="menu"
                        style={{ position: "absolute", left: "0", right: "0", bottom: "46px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "90", boxShadow: "0 -12px 40px rgba(0,0,0,.55)" }}
                      >
                        {(v.team || []).map((m, i1) => (
                          <button
                            key={i1}
                            role="menuitem"
                            onClick={m.pick}
                            className="mi"
                            style={{ width: "100%", display: "flex", gap: "10px", alignItems: "center", padding: "7px 8px", borderRadius: "7px", fontSize: "13px", color: "#b8aea8" }}
                          >
                            <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#231812", border: "1px solid #46372f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "10px", fontWeight: "600", color: "#ffe0cf" }}>
                              {m.ini}
                            </span>
                            {m.name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>NOTES</div>
                  <textarea
                    aria-label="Note"
                    value={v.noteText}
                    onChange={v.set_noteText}
                    placeholder="Add a note about this lead"
                    rows="3"
                    style={{ width: "100%", resize: "vertical", borderRadius: "9px", background: "#141010", border: "1px solid #2d2421", color: "#f7f3f0", font: "inherit", fontSize: "13px", padding: "10px 12px" }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
                    <button
                      onClick={v.saveNote}
                      className="hv"
                      style={{ height: "30px", padding: "0 12px", borderRadius: "7px", border: "1px solid #2d2421", background: "#1a1514", fontSize: "12.5px" }}
                    >
                      Save note
                    </button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px" }}>
  {(v.noteList || []).map((n, i1) => (
    <div key={i1} style={{ padding: "9px 11px", borderRadius: "8px", background: "#141010", border: "1px solid #211b19", fontSize: "13px" }}>
      <div style={{ whiteSpace: "pre-wrap" }}>{n.body}</div>
      <div className="sub" style={{ fontSize: "11.5px", marginTop: "4px" }}>{n.by}{" · "}{n.when}</div>
    </div>
  ))}
</div>
                </div>
              </>
            ) : null}
            {v.tabAudit ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "10px" }}>
                  {(v.d.scores || []).map((s, i1) => (
                    <div
                      key={i1}
                      style={{ padding: "12px 8px", borderRadius: "9px", background: "#141010", border: "1px solid #211b19", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}
                    >
                      <div style={{ position: "relative", width: "48px", height: "48px" }}>
                        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
                          <circle cx="24" cy="24" r="19" fill="none" stroke="#211b19" strokeWidth="4" />
                          <circle
                            cx="24"
                            cy="24"
                            r="19"
                            fill="none"
                            stroke={s.col}
                            strokeWidth="4"
                            strokeLinecap="round"
                            strokeDasharray={`${s.dash} 120`}
                            transform="rotate(-90 24 24)"
                          />
                        </svg>
                        <span
                          className="mono"
                          style={{ position: "absolute", inset: "0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13.5px" }}
                        >
                          {s.v}
                        </span>
                      </div>
                      <span style={{ fontSize: "11.5px", color: "#9a8f88", textAlign: "center" }}>{s.l}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: "12px", color: "#9a8f88", letterSpacing: ".05em", marginBottom: "8px" }}>TOP ISSUES</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {(v.d.issues || []).map((i, i1) => (
                      <div
                        key={i1}
                        style={{ padding: "10px 12px", borderRadius: "9px", background: "#141010", border: "1px solid #211b19" }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontSize: "11px", padding: "1px 7px", borderRadius: "5px", background: i.bg, color: i.col }}>{i.sev}</span>
                          <span style={{ fontSize: "13px", fontWeight: "500" }}>{i.t}</span>
                        </div>
                        <div style={{ fontSize: "12.5px", color: "#9a8f88", marginTop: "4px" }}>{i.d}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <a
                  href="/auditor"
                  className="pri"
                  style={{ height: "34px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", textAlign: "center" }}
                >
                  {"Run full audit "}
                  <svg
                    className="i"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <use href="#i-arrow-up-right" />
                  </svg>
                </a>
              </>
            ) : null}
            {v.tabAds ? (
              <>
                <div style={{ padding: "10px 12px", borderRadius: "9px", background: "#141010", border: "1px solid #2d2421", fontSize: "12.5px", color: "#b8aea8", display: "flex", gap: "9px" }}>
                  <span style={{ color: "#E6A44B", display: "flex", marginTop: "1px" }}>
                    <svg
                      className="i"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <use href="#i-info" />
                    </svg>
                  </span>
                  <span>Activity below is observed from public ad libraries. Spend is not available from these sources and is not shown.</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {(v.d.ads || []).map((a, i1) => (
                    <div
                      key={i1}
                      style={{ padding: "12px", borderRadius: "9px", background: "#141010", border: "1px solid #211b19", display: "flex", flexDirection: "column", gap: "8px" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ fontSize: "13px", fontWeight: "500" }}>{a.p}</span>
                        <span style={{ fontSize: "12px", color: a.col }}>{a.st}</span>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", fontSize: "12px" }}>
                        <div>
                          <div style={{ color: "#9a8f88" }}>First seen</div>
                          <div className="mono">{a.f}</div>
                        </div>
                        <div>
                          <div style={{ color: "#9a8f88" }}>Last seen</div>
                          <div className="mono">{a.l}</div>
                        </div>
                        <div>
                          <div style={{ color: "#9a8f88" }}>Active</div>
                          <div className="mono">{a.dur}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {v.d.noAds ? (
                  <div style={{ padding: "20px", textAlign: "center", border: "1px dashed #2d2421", borderRadius: "9px", color: "#9a8f88", fontSize: "13px" }}>
                    No advertising activity observed in the last 90 days.
                  </div>
                ) : null}
              </>
            ) : null}
            {v.tabActivity ? (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {(v.d.history || []).map((h, i1) => (
                  <div key={i1} style={{ display: "flex", gap: "12px", paddingBottom: "16px", position: "relative" }}>
                    <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "#1a1514", border: "2px solid #f2682a", marginTop: "5px", flex: "none" }} />
                    <div>
                      <div style={{ fontSize: "13px" }}>{h.t}</div>
                      <div className="mono" style={{ fontSize: "11.5px", color: "#9a8f88" }}>{h.w}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div style={{ position: "relative", display: "flex", gap: "8px", padding: "14px 20px", borderTop: "1px solid #2d2421", background: "#0e0c0b" }}>
            <button
              onClick={v.drawerCollection}
              className="hv"
              style={{ flex: "1", height: "36px", borderRadius: "8px", border: "1px solid #2d2421", background: "#1a1514", fontSize: "13px", textAlign: "center" }}
            >
              Add to collection
            </button>
            <button
              onClick={v.drawerQualify}
              className="pri"
              style={{ flex: "1", height: "36px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", textAlign: "center" }}
            >
              Mark qualified
            </button>
          </div>
        </aside>
      </>
    ) : null}
  </>
);

const Inner = createPage(Component, renderMain, renderOverlays);

// Lead rows come from the API. ROWS (shared with the other, still sample-data pages) is emptied while this
// page is open and restored when it closes.
let sampleRows = null;
const THR = { v: 70 }; // high-priority threshold from Settings
const PS = 10;
const VKEY = { 'All results': 'all', 'High priority': 'high', 'Poor website': 'poor' };
const PD = { sig: '', pending: null, rows: [], total: 0, counts: { all: 0, high: 0, poor: 0 }, tags: [], extra: null, tok: 0 };
const DEFAULT_P = { q: '', v: 'all', sortKey: 'score', sortDir: 'desc', page: 0, minScore: 0, tag: '', newest: false };
async function fetchPage(p) {
  const tok = ++PD.tok;
  const u = new URLSearchParams({ pageSize: String(PS), page: String(p.page + 1), sort: p.newest ? 'recent' : p.sortKey === 'business' ? 'name' : 'score', dir: p.sortDir, view: p.v, counts: '1' });
  if (p.q) u.set('q', p.q);
  if (p.tag) u.set('tag', p.tag);
  api.get('/tags').then((r) => { PD.tags = r.tags; }).catch(() => {});
  if (p.minScore) u.set('minScore', String(p.minScore));
  const r = await api.get('/leads?' + u);
  if (tok !== PD.tok) return; // a newer request replaced this one
  PD.rows = r.leads.map(toRow); PD.total = r.total; PD.counts = r.counts || PD.counts; PD.sig = JSON.stringify(p);
  ROWS.length = 0; ROWS.push(...PD.rows);
  if (PD.extra && !ROWS.find((x) => x.id === PD.extra.id)) ROWS.push(PD.extra);
}
async function reloadRows() {
  PD.sig = ''; PD.pending = null; PD.extra = null;
  await fetchPage(DEFAULT_P);
}

export default function LeadGenerationPage() {
  const [ver, setVer] = useState(0);
  const [err, setErr] = useState('');
  if (!sampleRows) { sampleRows = ROWS.slice(); ROWS.length = 0; }
  useEffect(() => {
    reloadRows().then(() => setVer(1)).catch((e) => { setErr(e.message); setVer(1); });
    return () => { ROWS.length = 0; ROWS.push(...sampleRows); sampleRows = null; };
  }, []);
  if (err) console.error('Could not load leads:', err);
  return <Inner key={ver} />;
}
