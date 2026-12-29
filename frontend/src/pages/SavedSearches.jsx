// Generated from design/templates/01-saved.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

// Every lead search is stored. "Saved" marks the ones you want to keep handy; Run again starts a fresh search with the same settings.
const SS={ list:[], loaded:false, loading:false };
function loadSS(self){ if(SS.loading) return; SS.loading=true; api.get('/searches').then(r=>{ SS.list=r.searches; }).catch(e=>sToast(self,e.message)).finally(()=>{ SS.loading=false; SS.loaded=true; self.setState({}); }); }
const ago=(t)=>{ const m=Math.round((Date.now()-new Date(t))/60000); if(m<2) return 'Just now'; if(m<60) return m+' min ago'; const h=Math.round(m/60); if(h<24) return h+' h ago'; return Math.round(h/24)+' days ago'; };
const PAGE={active:'saved',crumb:'Saved Searches',
 state:{q:'',view:'All'},
 vals(self,S){ const set=(o)=>self.setState(o); const q=S.q.trim().toLowerCase();
  if(!SS.loaded) loadSS(self);
  const inView=(x,v)=>v==='All'||(v==='Saved'?x.saved:!x.saved);
  const cnt=(v)=>SS.list.filter(x=>inView(x,v)).length;
  const list=SS.list.filter(x=>inView(x,S.view)&&(!q||(x.name+' '+x.query+' '+x.location).toLowerCase().includes(q)));
  return {q:S.q,set_q:(e)=>set({q:e.target.value}),empty:list.length===0,
   views:['All','Saved','Not saved'].map(v=>({label:v,n:cnt(v),on:S.view===v,bg:S.view===v?'#1e1816':'transparent',col:S.view===v?'#f7f3f0':'#9a8f88',pick:()=>set({view:v})})),
   rows:list.map(x=>({name:x.name,sub:x.maxResults+' results max · '+x.spent+' credits spent'+(x.status==='RUNNING'||x.status==='QUEUED'?' · running':(x.error?' · '+x.error:'')),market:x.location,matches:fmt(x.found),fresh:0,last:ago(x.createdAt),alert:x.saved,
    flip:async()=>{ try{ const r=await api.patch('/searches/'+x.id,{saved:!x.saved}); x.saved=r.search.saved; sToast(self,r.search.saved?'Saved':'Removed from saved'); set({}); }catch(e){ sToast(self,e.message); } },
    rerun:async()=>{ const est=Math.ceil(x.maxResults/20)*10; if(!window.confirm('Run this search again? It is capped at '+est+' credits; pages already fetched are free.')) return; try{ await api.post('/searches',{query:x.query,location:x.location,maxResults:x.maxResults,budget:est,name:x.name}); sToast(self,'Search started. Open Lead Generation to follow it.'); SS.loaded=false; set({}); }catch(e){ sToast(self,e.message); } }}))}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">Saved Searches</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Every lead search you have run. Save the ones worth repeating, then run them again.</div>
      </div>
      <a
        href="/leads"
        className="pri"
        style={{ height: "36px", padding: "0 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", display: "flex", alignItems: "center", gap: "7px" }}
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
          <use href="#i-plus" />
        </svg>
        {" New search"}
      </a>
    </div>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", padding: "12px 14px", borderBottom: "1px solid #2d2421" }}>
        <div className="seg" role="radiogroup" aria-label="Filter">
          {(v.views || []).map((vv, i1) => (
            <button key={i1} role="radio" aria-checked={vv.on} onClick={vv.pick} style={{ background: vv.bg, color: vv.col }}>
              {vv.label}{" "}
              <span className="mono" style={{ opacity: ".6" }}>{vv.n}</span>
            </button>
          ))}
        </div>
        <label style={{ position: "relative", display: "flex", alignItems: "center", flex: "1 1 200px", maxWidth: "300px" }}>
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
            value={v.q}
            onChange={v.set_q}
            placeholder="Search saved searches"
            aria-label="Search saved searches"
            style={{ height: "32px", paddingLeft: "32px" }}
          />
        </label>
      </div>
      <div className="ovf">
        <table className="t" style={{ minWidth: "860px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "30%" }}>Search</th>
              <th scope="col" style={{ width: "14%" }}>Market</th>
              <th scope="col" style={{ width: "14%" }}>Matches</th>
              <th scope="col" style={{ width: "14%" }}>Last run</th>
              <th scope="col" style={{ width: "10%" }}>Saved</th>
              <th scope="col" style={{ width: "18%" }}>
                <br />
              </th>
            </tr>
          </thead>
          <tbody>
            {(v.rows || []).map((r, i1) => (
              <tr key={i1} className="trh">
                <td>
                  <span style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <span style={{ fontWeight: "500" }}>{r.name}</span>
                    <span className="sub" style={{ fontSize: "12px" }}>{r.sub}</span>
                  </span>
                </td>
                <td style={{ color: "#b8aea8" }}>{r.market}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <span className="mono">{r.matches}</span>
                  {r.fresh ? (
                    <span className="pill" style={{ marginLeft: "8px", background: "rgba(242,104,42,.14)", color: "#ffae85" }}>+{r.fresh}{" new"}</span>
                  ) : null}
                </td>
                <td style={{ color: "#b8aea8" }}>{r.last}</td>
                <td>
                  <input type="checkbox" className="tg" aria-label={`Save ${r.name}`} checked={r.alert} onChange={r.flip} />
                </td>
                <td>
                  <span style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                    <button onClick={r.rerun} className="btn" style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}>Run again</button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.empty ? (
          <div style={{ padding: "44px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>No searches yet. Run one from Lead Generation.</div>
        ) : null}
      </div>
    </section>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
