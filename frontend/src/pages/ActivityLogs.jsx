// Generated from design/templates/10-logs.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, sToast, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

const TYPES=['All','Search','Lead','Audit','Task','Engine','Collection','Team','Settings','Auth'];
const RS={ok:['Success','rgba(54,201,143,.12)','#5fd6a8'],warn:['Warning','rgba(230,164,75,.11)','#efc085'],fail:['Failed','rgba(240,100,107,.14)','#f58a90']};
const when=(d)=>{ const x=new Date(d); const t=x.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false}); const days=Math.floor((new Date().setHours(0,0,0,0)-new Date(x).setHours(0,0,0,0))/864e5); return (days===0?'Today':days===1?'Yesterday':x.toLocaleDateString([], {day:'numeric',month:'short'}))+', '+t; };
const AL={data:{events:[],total:0,actors:[]},key:'',loading:false};
// Loads whenever the filters change. Typing in the search box is debounced.
function loadLog(self,key,params){ if(AL.loading||AL.key===key) return; AL.loading=true; AL.key=key;
 api.get('/activity?'+params).then(r=>{ AL.data=r; }).catch(e=>{ AL.key=''; sToast(self,e.message); }).finally(()=>{ AL.loading=false; self.setState({}); }); }
const PAGE={active:'logs',crumb:'Activity Logs',
 state:{q:'',type:'All',actor:'All actors',limit:20,open:{},busy:false},
 vals(self,S){ const set=(o)=>self.setState(o);
  const params=new URLSearchParams({type:S.type,actor:S.actor,q:S.q.trim(),limit:String(S.limit)}).toString();
  if(AL.key!==params&&!AL.loading) setTimeout(()=>loadLog(self,params,params),S.q?250:0);
  const d=AL.data;
  const exportLog=async()=>{ if(S.busy) return; set({busy:true}); try{ const all=await api.get('/activity?'+new URLSearchParams({type:S.type,actor:S.actor,q:S.q.trim(),limit:'2000'})); const esc=(c)=>'"'+String(c??'').replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')+'"'; const csv=[['Time','Actor','Type','Event','Detail','Result']].concat(all.events.map(e=>[new Date(e.at).toISOString(),e.actor,e.type,e.text,e.detail,e.result])).map(r=>r.map(esc).join(',')).join('\n'); const u=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const a=document.createElement('a'); a.href=u; a.download='activity-log.csv'; a.click(); URL.revokeObjectURL(u); sToast(self,all.events.length+' events exported'); }catch(e){ sToast(self,e.message); } set({busy:false}); };
  return {q:S.q,set_q:(e)=>set({q:e.target.value,limit:20}),actor:S.actor,set_actor:(e)=>set({actor:e.target.value,limit:20}),actors:['All actors'].concat(d.actors).map(a=>({a})),empty:d.total===0&&!AL.loading,shown:d.events.length,total:d.total,moreOp:d.total>S.limit?1:0.4,more:()=>{ if(d.total>S.limit) set({limit:S.limit+20}); else sToast(self,'All events are loaded'); },
   exportLog,
   types:TYPES.map(t=>({label:t,on:S.type===t,bg:S.type===t?'#1e1816':'transparent',col:S.type===t?'#f7f3f0':'#9a8f88',pick:()=>set({type:t,limit:20})})),
   rows:d.events.map(e=>{ const r=RS[e.result]; const on=!!S.open[e.id]; return {time:when(e.at),actor:e.actor,ini:e.actor==='System'?'SY':iniOf(e.actor),type:e.type,text:e.text,detail:e.detail||'No further detail',open:on,res:r[0],bg:r[1],col:r[2],toggle:()=>set({open:Object.assign({},S.open,{[e.id]:!on})})}; })}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "660px" }}>
        <h1 className="h1">Activity Logs</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>An audit trail of who did what in this workspace. Showing the last 90 days.</div>
      </div>
      <button onClick={v.exportLog} className="btn">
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
          <use href="#i-download" />
        </svg>
        {" Export CSV"}
      </button>
    </div>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", padding: "12px 14px", borderBottom: "1px solid #2d2421" }}>
        <div className="seg" role="radiogroup" aria-label="Event type">
          {(v.types || []).map((t, i1) => (
            <button key={i1} role="radio" aria-checked={t.on} onClick={t.pick} style={{ background: t.bg, color: t.col }}>{t.label}</button>
          ))}
        </div>
        <label style={{ position: "relative", display: "flex", alignItems: "center", flex: "1 1 180px", maxWidth: "280px" }}>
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
            placeholder="Search events"
            aria-label="Search events"
            style={{ height: "32px", paddingLeft: "32px" }}
          />
        </label>
        <span className="sw" style={{ width: "160px" }}>
          <select
            className="fld"
            aria-label="Actor"
            value={v.actor}
            onChange={v.set_actor}
            style={{ height: "32px", fontSize: "12.5px" }}
          >
            {(v.actors || []).map((o, i1) => (<option key={i1}>{o.a}</option>))}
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
      <div className="ovf">
        <table className="t" style={{ minWidth: "820px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "16%" }}>Time</th>
              <th scope="col" style={{ width: "16%" }}>Actor</th>
              <th scope="col" style={{ width: "14%" }}>Type</th>
              <th scope="col" style={{ width: "42%" }}>Event</th>
              <th scope="col" style={{ width: "12%" }}>Result</th>
            </tr>
          </thead>
          <tbody>
            {(v.rows || []).map((e, i1) => (
              <tr key={i1} className="trh" style={{ cursor: "pointer" }} onClick={e.toggle}>
                <td className="mono" style={{ fontSize: "12px", color: "#b8aea8" }}>{e.time}</td>
                <td>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ width: "22px", height: "22px", borderRadius: "50%", background: "#1e1816", border: "1px solid #352a26", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "9px", fontWeight: "600", color: "#ffe0cf" }}>
                      {e.ini}
                    </span>
                    {e.actor}
                  </span>
                </td>
                <td>
                  <span className="pill" style={{ background: "rgba(184,174,168,.1)", color: "#d2c9c3" }}>{e.type}</span>
                </td>
                <td>
                  <span style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                    <span>{e.text}</span>
                    {e.open ? (
                      <span className="mono sub" style={{ fontSize: "11.5px", lineHeight: "1.6", whiteSpace: "normal" }}>{e.detail}</span>
                    ) : null}
                  </span>
                </td>
                <td>
                  <span className="pill" style={{ background: e.bg, color: e.col }}>
                    <span className="dot" style={{ background: e.col }} />
                    {e.res}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.empty ? (
          <div style={{ padding: "44px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>No events match these filters.</div>
        ) : null}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", padding: "12px 14px", borderTop: "1px solid #2d2421" }}>
        <span className="sub">{"Showing "}{v.shown}{" of "}{v.total}{" events"}</span>
        <button onClick={v.more} className="btn" style={{ height: "30px", fontSize: "12.5px", opacity: v.moreOp }}>Load more</button>
      </div>
    </section>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
