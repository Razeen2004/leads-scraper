// Generated from design/templates/12-providers.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';
import { isAdmin } from '../lib/auth.js';

const STY={Connected:['rgba(54,201,143,.12)','#5fd6a8'],Degraded:['rgba(230,164,75,.13)','#efc085'],Disabled:['rgba(184,174,168,.12)','#b8aea8'],'No recent calls':['rgba(184,174,168,.12)','#b8aea8']};
const DP={providers:[],limit:null,events:[],key:null,keyDraft:'',keyBusy:false,loaded:false,loading:false,testing:false};
function loadProviders(self){ if(DP.loading) return; DP.loading=true; Promise.all([api.get('/providers'),api.get('/providers/events'),isAdmin()?api.get('/providers/key').catch(()=>null):null]).then(([p,e,k])=>{ DP.providers=p.providers; DP.limit=p.dailyLimit; DP.events=e.events; DP.key=k; }).catch(e=>sToast(self,e.message)).finally(()=>{ DP.loading=false; DP.loaded=true; self.setState({}); }); }
const PAGE={active:'providers',crumb:'Data Providers',
 state:{},
 vals(self,S){
  if(!DP.loaded&&!DP.loading) setTimeout(()=>loadProviders(self),0);
  const admin=isAdmin();
  const cards=DP.providers.map(p=>{ const st=STY[p.status]; const pct=DP.limit?Math.min(100,p.creditsToday/DP.limit*100):0; return {name:p.name,cat:p.category+' · '+p.costPerCall+' credits a call',on:p.enabled,status:p.status,bg:st[0],col:st[1],lat:p.avgMs!=null?fmt(p.avgMs)+' ms':'—',ok:p.success!=null?(p.success*100).toFixed(1)+'%':'—',role:fmt(p.calls),q:pct<1&&p.creditsMonth?'<1':pct.toFixed(0),qw:Math.max(pct,p.creditsMonth?2:0).toFixed(1),qc:pct>=70?'#E6A44B':'#f2682a',op:p.enabled?1:0.6,
   flip:async()=>{ if(!admin){ sToast(self,'Only administrators can switch data sources'); return; } try{ await api.patch('/providers/'+p.key,{enabled:!p.enabled}); sToast(self,p.name+(p.enabled?' switched off':' switched on')); DP.loaded=false; self.setState({}); }catch(e){ sToast(self,e.message); } }}; });
  const saveKey=async()=>{ if(DP.keyBusy||!admin) return; const key=DP.keyDraft.trim(); if(key.length<10){ sToast(self,'Paste the full API key first'); return; } DP.keyBusy=true; self.setState({}); try{ const r=await api.put('/providers/key',{key}); DP.key=r; DP.keyDraft=''; sToast(self,'Key checked with Scrapier and saved'+(r.balance!=null?' · '+fmt(r.balance)+' credits available':'')); }catch(e){ sToast(self,e.message); } DP.keyBusy=false; self.setState({}); };
  const removeKey=async()=>{ if(!admin||!window.confirm('Remove the key saved in the dashboard? The server will fall back to its environment key if it has one.')) return; try{ DP.key=await api.del('/providers/key'); sToast(self,'Dashboard key removed'); self.setState({}); }catch(e){ sToast(self,e.message); } };
  const K=DP.key; const keyLine=!K?'':K.set?('In use: '+K.hint+' · saved '+(K.source==='dashboard'?'in this dashboard':'in the server environment')):'No key set yet. Nothing can be searched or audited until you add one.';
  return {cards,showKey:admin,keyLine,keyWarn:K&&!K.set,keyFromDash:!!(K&&K.source==='dashboard'),keyDraft:DP.keyDraft,set_keyDraft:(e)=>{ DP.keyDraft=e.target.value; self.setState({}); },keySave:saveKey,keyRemove:removeKey,keyLabel:DP.keyBusy?'Checking…':'Check and save',
   testLabel:DP.testing?'Testing…':'Test connection',
   testConn:async()=>{ if(DP.testing) return; if(!admin){ sToast(self,'Only administrators can test the connection'); return; } DP.testing=true; self.setState({}); try{ const r=await api.post('/providers/test'); sToast(self,r.ok?'Scrapier responded in '+r.ms+' ms (no credits used)':(r.error||'Scrapier answered with status '+r.status)); }catch(e){ sToast(self,e.message); } DP.testing=false; self.setState({}); },
   events:DP.events.map(e=>({t:new Date(e.at).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}),p:e.provider,m:e.message,l:e.level,bg:'rgba(230,164,75,.13)',col:'#efc085'}))}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "680px" }}>
        <h1 className="h1">Data Providers</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>The Scrapier data sources this app uses. Switch one off to stop all calls to it.</div>
      </div>
      <button
        onClick={v.testConn}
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
          <use href="#i-check-circle" />
        </svg>
        {v.testLabel}
      </button>
    </div>
 {v.showKey ? (
      <section className="card" aria-label="Scrapier API key" style={{ position: "relative", padding: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
          <span style={{ fontSize: "14px", fontWeight: "500" }}>Scrapier API key</span>
          <span className="mono" style={{ fontSize: "12px", color: v.keyWarn ? "#f58a90" : "#b8aea8" }}>{v.keyLine}</span>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input className="fld" type="password" autoComplete="off" spellCheck="false" value={v.keyDraft} onChange={v.set_keyDraft} placeholder="Paste a Scrapier API key" aria-label="Scrapier API key" style={{ flex: "1 1 320px" }} />
          <button onClick={v.keySave} className="pri" style={{ height: "36px", padding: "0 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}>{v.keyLabel}</button>
          {v.keyFromDash ? (<button onClick={v.keyRemove} className="btn" style={{ height: "36px", padding: "0 14px", fontSize: "13px" }}>Remove</button>) : null}
        </div>
        <span className="sub" style={{ fontSize: "12px" }}>The key is checked with Scrapier (free) before it is saved, stored encrypted on your server and never shown again. A key saved here replaces the one in the server environment.</span>
      </section>
    ) : null}
    <div style={{ position: "relative", display: "flex", gap: "2px", borderBottom: "1px solid #2d2421" }}>
      <a href="/usage" className="tab" style={{ color: "#9a8f88", borderBottom: "2px solid transparent" }}>API usage</a>
      <a href="/providers" className="tab" style={{ color: "#f7f3f0", borderBottom: "2px solid #ff7f45" }}>Data providers</a>
    </div>
    <section
      aria-label="Providers"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: "14px" }}
    >
      {(v.cards || []).map((p, i1) => (
        <div
          key={i1}
          className="card"
          style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "14px", opacity: p.op }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
            <span style={{ width: "38px", height: "38px", borderRadius: "10px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: "#1e1816", border: "1px solid #352a26", color: "#ff9a66" }}>
              <svg
                className="i"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-database" />
              </svg>
            </span>
            <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "14.5px", fontWeight: "500" }}>{p.name}</span>
              <span className="sub" style={{ fontSize: "12px" }}>{p.cat}</span>
            </span>
            <input type="checkbox" className="tg" aria-label={`Enable ${p.name}`} checked={p.on} onChange={p.flip} />
          </div>
          <span className="pill" style={{ alignSelf: "flex-start", background: p.bg, color: p.col }}>
            <span className="dot" style={{ background: p.col }} />
            {p.status}
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "10px" }}>
            <div>
              <div className="mono" style={{ fontSize: "17px" }}>{p.lat}</div>
              <div className="sub" style={{ fontSize: "11.5px" }}>Latency</div>
            </div>
            <div>
              <div className="mono" style={{ fontSize: "17px" }}>{p.ok}</div>
              <div className="sub" style={{ fontSize: "11.5px" }}>Success, 30d</div>
            </div>
            <div>
              <div className="mono" style={{ fontSize: "17px" }}>{p.role}</div>
              <div className="sub" style={{ fontSize: "11.5px" }}>Calls, 30d</div>
            </div>
          </div>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "6px" }}>
              <span style={{ color: "#9a8f88" }}>Share of today's limit</span>
              <span className="mono">{p.q}%</span>
            </div>
            <div style={{ height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
              <div style={{ width: `${p.qw}%`, height: "100%", background: p.qc }} />
            </div>
          </div>
        </div>
      ))}
    </section>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ padding: "16px 18px 12px" }}>
        <h2 className="h2">Health events</h2>
      </div>
      <div className="ovf">
        <table className="t" style={{ minWidth: "640px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "18%" }}>Time</th>
              <th scope="col" style={{ width: "22%" }}>Provider</th>
              <th scope="col" style={{ width: "46%" }}>Event</th>
              <th scope="col" style={{ width: "14%" }}>Level</th>
            </tr>
          </thead>
          <tbody>
            {(v.events || []).map((e, i1) => (
              <tr key={i1} className="trh">
                <td className="mono" style={{ color: "#b8aea8", fontSize: "12.5px" }}>{e.t}</td>
                <td style={{ fontWeight: "500" }}>{e.p}</td>
                <td style={{ color: "#b8aea8" }}>{e.m}</td>
                <td>
                  <span className="pill" style={{ background: e.bg, color: e.col }}>{e.l}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  </>
);

const renderOverlays = () => null;

export default createPage(Component, renderMain, renderOverlays);
