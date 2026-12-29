// Generated from design/templates/08-sales.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { fmt, sToast, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

// Pipeline numbers are counted from your leads. Company profiles come from the sales engine (Crunchbase 20 credits, Trustpilot 20 credits).
const SALES={ data:null, profiles:[], key:null, loading:false, loadedProfiles:false };
const DAYS={'Last 30 days':30,'Last 90 days':90,'Last 12 months':365};
function loadSales(self,range){ if(SALES.loading) return; SALES.loading=true; SALES.key=range; api.get('/sales/summary?days='+DAYS[range]).then(r=>{ SALES.data=r; }).catch(e=>sToast(self,e.message)).finally(()=>{ SALES.loading=false; self.setState({}); }); }
function loadProfiles(self){ SALES.loadedProfiles=true; api.get('/sales/profiles').then(r=>{ SALES.profiles=r.profiles; }).catch(e=>sToast(self,e.message)).finally(()=>self.setState({})); }
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const PAGE={active:'sales',crumb:'Sales Intelligence',
 state:{range:'Last 30 days',fCo:'',fDom:'',fSrc:{crunchbase:true,trustpilot:true},busy:false},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(SALES.key!==S.range&&!SALES.loading) loadSales(self,S.range);
  if(!SALES.loadedProfiles) loadProfiles(self);
  const d=SALES.data||{discovered:0,qualified:0,contacted:0,won:0,medianDaysToClose:null,buckets:[],segments:[]};
  const st=[['Discovered',d.discovered,'#ff8a4c'],['Qualified',d.qualified,'#ff7f45'],['Contacted',d.contacted,'#f2682a'],['Won',d.won,'#36C98F']];
  const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—';
  const labels=d.buckets.map((b,i)=>S.range==='Last 30 days'?'W'+(i+1):MON[new Date(b.start).getMonth()]);
  const mx=Math.max(1,...d.buckets.map(b=>b.won));
  const chosen=Object.keys(S.fSrc).filter(k=>S.fSrc[k]); const est=chosen.length*20;
  const lookup=async()=>{ if(S.busy) return; const company=S.fCo.trim(); if(company.length<2){ sToast(self,'Enter the company name'); return; } if(!chosen.length){ sToast(self,'Pick at least one source'); return; }
   set({busy:true});
   try{ const {run}=await api.post('/engines/sales/runs',{input:{company,...(S.fDom.trim()?{domain:S.fDom.trim()}:{}),sources:chosen},budget:est,label:company});
    let r; for(let i=0;i<60;i++){ await new Promise(x=>setTimeout(x,2000)); r=await api.get('/engines/runs/'+run.id); if(!['QUEUED','RUNNING'].includes(r.run.status)) break; }
    if(r.run.status==='FAILED') sToast(self,r.run.note||'Lookup failed. No credits were charged.'); else sToast(self,'Profile built for '+company+(r.run.spent?' · '+r.run.spent+' credits':''));
    SALES.loadedProfiles=false; set({busy:false,fCo:'',fDom:''}); }
   catch(e){ set({busy:false}); sToast(self,e.message); } };
  return {range:S.range,set_range:(e)=>set({range:e.target.value}),totalWon:d.won,
   kpis:[{label:'Leads discovered',value:fmt(d.discovered),sub:'Saved in this period',col:'#b8aea8'},{label:'Qualified rate',value:pct(d.qualified,d.discovered),sub:d.qualified+' qualified',col:'#b8aea8'},{label:'Win rate',value:pct(d.won,d.contacted),sub:'Of contacted leads',col:'#5fd6a8'},{label:'Median days to close',value:d.medianDaysToClose==null?'—':String(d.medianDaysToClose),sub:'From first contact to won',col:'#b8aea8'}],
   stages:st.map((x,i)=>({name:x[0],n:fmt(x[1]),conv:i?pct(x[1],st[i-1][1]):'',w:d.discovered?Math.max(3,x[1]/d.discovered*100):3,col:x[2]})),
   bars:d.buckets.map((b,i)=>({v:b.won,h:Math.round(b.won/mx*100)*0.78,l:labels[i]})),
   segs:d.segments.map(g=>({name:g.name,leads:fmt(g.leads),won:g.won,rate:(g.won/g.leads*100).toFixed(1)+'%',bar:g.won/g.leads*100*2.6,svc:g.service})).sort((a,b)=>parseFloat(b.rate)-parseFloat(a.rate)),
   fCo:S.fCo,set_fCo:(e)=>set({fCo:e.target.value}),fDom:S.fDom,set_fDom:(e)=>set({fDom:e.target.value}),fKey:(e)=>{ if(e.key==='Enter') lookup(); },
   fSrcs:[['crunchbase','Crunchbase'],['trustpilot','Trustpilot']].map(([k,l])=>({label:l,on:!!S.fSrc[k],bg:S.fSrc[k]?'#3a2418':'transparent',col:S.fSrc[k]?'#f7f3f0':'#9a8f88',pick:()=>set({fSrc:{...S.fSrc,[k]:!S.fSrc[k]}})})),
   lookup,lookupLabel:S.busy?'Building…':'Build profile',cost:est+' credits',hasProfiles:SALES.profiles.length>0,
   profiles:SALES.profiles.map(p=>({name:p.company,line:[p.hq,p.founded?'founded '+p.founded.slice(0,4):null,p.industries&&p.industries[0]].filter(Boolean).join(' · ')||'No company details found',funding:p.fundingUsd?'$'+Math.round(p.fundingUsd/1e6)+'M raised':'Funding not listed',rating:p.reviews?p.reviews.average+' / 5 on '+p.reviews.sample+' recent reviews':'No review data',signals:(p.signals||[]).join(' · ')||'No buying signals found',score:p.score,scol:p.score>=70?'#5fd6a8':(p.score>=50?'#efc085':'#b8aea8'),domain:p.domain||''}))}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "660px" }}>
        <h1 className="h1">Sales Intelligence</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>How leads move from discovery to a closed deal, and which segments convert best.</div>
      </div>
      <span className="sw" style={{ width: "170px" }}>
        <select className="fld" aria-label="Date range" value={v.range} onChange={v.set_range}>
          <option>Last 30 days</option>
          <option>Last 90 days</option>
          <option>Last 12 months</option>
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
    </div>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <span className="sub" style={{ fontSize: "13px" }}>{k.label}</span>
          <span className="mono" style={{ fontSize: "28px", letterSpacing: "-.02em" }}>{k.value}</span>
          <span style={{ fontSize: "12px", color: k.col }}>{k.sub}</span>
        </div>
      ))}
    </section>
    <div style={{ position: "relative", display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <section
        className="card"
        style={{ flex: "1 1 360px", minWidth: "0", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}
      >
        <div>
          <h2 className="h2">Pipeline</h2>
          <div className="sub" style={{ marginTop: "2px" }}>Lead stages, with conversion from the previous stage</div>
        </div>
        {(v.stages || []).map((s, i1) => (
          <div key={i1} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span>{s.name}</span>
              <span style={{ display: "flex", gap: "10px" }}>
                <span className="mono">{s.n}</span>
                <span className="mono sub" style={{ minWidth: "44px", textAlign: "right" }}>{s.conv}</span>
              </span>
            </div>
            <span style={{ height: "8px", borderRadius: "4px", background: "#211b19", overflow: "hidden" }}>
              <span style={{ display: "block", width: `${s.w}%`, height: "100%", borderRadius: "4px", background: s.col }} />
            </span>
          </div>
        ))}
      </section>
      <section
        className="card"
        style={{ flex: "1 1 420px", minWidth: "0", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 className="h2">Leads won per period</h2>
            <div className="sub" style={{ marginTop: "2px" }}>Closed deals originating in Scrapier</div>
          </div>
          <span className="mono sub">{v.totalWon}{" total"}</span>
        </div>
        <div
          role="img"
          aria-label="Leads won chart"
          style={{ display: "flex", alignItems: "flex-end", gap: "8px", height: "170px", paddingTop: "6px", borderBottom: "1px solid #2d2421" }}
        >
          {(v.bars || []).map((b, i1) => (
            <span
              key={i1}
              style={{ flex: "1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: "5px" }}
            >
              <span className="mono" style={{ fontSize: "11px", color: "#9a8f88" }}>{b.v}</span>
              <span style={{ width: "100%", maxWidth: "34px", height: `${b.h}%`, minHeight: "2px", borderRadius: "5px 5px 0 0", background: "linear-gradient(180deg,#ff7f45,#f2682a)" }} />
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          {(v.bars || []).map((b, i1) => (
            <span key={i1} className="mono sub" style={{ flex: "1", textAlign: "center", fontSize: "11px" }}>{b.l}</span>
          ))}
        </div>
      </section>
    </div>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", borderBottom: "1px solid #2d2421" }}>
        <h2 className="h2">Conversion by segment</h2>
        <div className="sub" style={{ marginTop: "2px" }}>Lead categories ranked by win rate</div>
      </div>
      <div className="ovf">
        <table className="t" style={{ minWidth: "640px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "30%" }}>Segment</th>
              <th scope="col" style={{ width: "14%" }}>Leads</th>
              <th scope="col" style={{ width: "14%" }}>Won</th>
              <th scope="col" style={{ width: "22%" }}>Win rate</th>
              <th scope="col" style={{ width: "20%" }}>Best service to pitch</th>
            </tr>
          </thead>
          <tbody>
            {(v.segs || []).map((g, i1) => (
              <tr key={i1} className="trh">
                <td style={{ fontWeight: "500" }}>{g.name}</td>
                <td className="mono">{g.leads}</td>
                <td className="mono">{g.won}</td>
                <td>
                  <span style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ width: "80px", height: "5px", borderRadius: "3px", background: "#211b19", overflow: "hidden" }}>
                      <span style={{ display: "block", width: `${g.bar}%`, height: "100%", background: "#ff7f45" }} />
                    </span>
                    <span className="mono">{g.rate}</span>
                  </span>
                </td>
                <td style={{ color: "#b8aea8" }}>{g.svc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
    <section aria-label="Company profiles" className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", borderBottom: "1px solid #2d2421" }}>
        <h2 className="h2">Company profiles</h2>
        <div className="sub" style={{ marginTop: "2px" }}>Funding, size and customer sentiment for a prospect, to prepare outreach</div>
      </div>
      <div style={{ padding: "12px 16px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", borderBottom: "1px solid #2d2421" }}>
        <input className="fld" aria-label="Company name" placeholder="Company name, e.g. Klarna" value={v.fCo} onChange={v.set_fCo} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 200px" }} />
        <input className="fld" aria-label="Company website" placeholder="Website (optional)" value={v.fDom} onChange={v.set_fDom} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 180px" }} />
        <div className="seg" role="group" aria-label="Sources">
          {(v.fSrcs || []).map((p, i1) => (
            <button key={i1} aria-pressed={p.on} onClick={p.pick} style={{ background: p.bg, color: p.col }}>{p.label}</button>
          ))}
        </div>
        <button onClick={v.lookup} className="pri" style={{ height: "36px" }}>{v.lookupLabel}</button>
        <span className="mono sub" style={{ fontSize: "12px" }}>{v.cost}</span>
      </div>
      {v.hasProfiles ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: "12px", padding: "14px 16px" }}>
          {(v.profiles || []).map((p, i1) => (
            <div key={i1} style={{ border: "1px solid #2d2421", borderRadius: "10px", padding: "12px 14px", display: "flex", flexDirection: "column", gap: "6px", background: "#0e0c0b" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                <span style={{ fontWeight: "500" }}>{p.name}</span>
                <span className="mono" style={{ color: p.scol, fontSize: "18px" }}>{p.score}</span>
              </div>
              <span className="sub" style={{ fontSize: "12px" }}>{p.line}</span>
              <span style={{ fontSize: "12.5px", color: "#b8aea8" }}>{p.funding}</span>
              <span style={{ fontSize: "12.5px", color: "#b8aea8" }}>{p.rating}</span>
              <span style={{ fontSize: "12.5px", color: "#efc085" }}>{p.signals}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ padding: "28px 16px", textAlign: "center" }} className="sub">No profiles yet. Enter a company above to build one.</div>
      )}
    </section>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
