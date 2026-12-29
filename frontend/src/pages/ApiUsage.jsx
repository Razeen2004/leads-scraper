// Generated from design/templates/13-usage.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';

const PROV=[['places','Places Index','Business discovery',1,'Connected','182 ms','99.4%','Primary',61,'https://api.places.internal/v2',600],['crawl','Web Crawler','Website fetching and rendering',1,'Connected','640 ms','98.1%','Primary',44,'https://crawl.internal/v1',240],['ads','Ad Library Observer','Advertising signals',1,'Degraded','1,420 ms','91.7%','Primary',72,'https://adobserver.internal/v1',120],['enrich','Contact Enrichment','Emails and phone numbers',1,'Connected','310 ms','97.9%','Fallback',38,'https://enrich.internal/v3',300],['dns','DNS & Tech Lookup','Stack and hosting detection',1,'Connected','95 ms','99.8%','Primary',12,'https://lookup.internal/v1',900],['serp','SERP Provider','Search rankings',0,'Not connected','—','—','—',0,'https://serp.internal/v1',60]];
// Chart series = the Scrapier endpoints the platform calls. [label, endpoint slug, colour]
const PCOL=[['Places search','#f2682a','google-maps'],['Website audit','#ff8a4c','seo-audit-tool'],['Tech lookup','#ff9a66','builtwith'],['Contact extractor','#5c4e47','contact-extractor']];
const MODULE_NAMES={leads:'Lead Generation',auditor:'Website Auditor',ads:'Advertising Intelligence',seo:'SEO and GEO',jobs:'Job Opportunities',sales:'Sales Intelligence'};
const MOD_COLS=['#f2682a','#ff8a4c','#ff9a66','#d9561c','#5c4e47'];
// Live numbers from /api/usage. Reloaded whenever the date range changes.
const USAGE={ data:null, days:null, loading:false };
function loadUsage(self,days){ if(USAGE.loading) return; USAGE.loading=true; api.get('/usage?days='+days).then(d=>{ USAGE.data=d; USAGE.days=days; }).catch(e=>sToast(self,e.message)).finally(()=>{ USAGE.loading=false; USAGE.days=USAGE.days??days; self.setState({}); }); }
const MODS=[['Lead Generation',9420,'#f2682a'],['Website Auditor',6310,'#ff8a4c'],['Advertising Intelligence',4880,'#ff9a66'],['Tasks and schedules',2970,'#d9561c'],['Other',1100,'#5c4e47']];
const STY={Connected:['rgba(54,201,143,.12)','#5fd6a8'],Degraded:['rgba(230,164,75,.13)','#efc085'],'Not connected':['rgba(184,174,168,.12)','#b8aea8'],Testing:['rgba(242,104,42,.14)','#ffae85']};
const PAGE={active:'usage',crumb:'API Usage',
 state:{range:'Last 30 days',hidden:{},hot:null,thr:75,emailOn:true,appOn:true,pauseOn:true,provs:PROV.map(p=>({id:p[0],name:p[1],cat:p[2],on:!!p[3],status:p[4],lat:p[5],ok:p[6],role:p[7],q:p[8],url:p[9],rpm:p[10],key:p[3]?'sk_live_••••••••••••••••4f2a':'',retry:true,testing:false})),cfgId:null,showKey:false,addOpen:false,addType:'Search results provider',addName:'',cdraft:null},
 vals(self,S){ const set=(o)=>self.setState(o);
  const N=S.range==='Last 7 days'?7:(S.range==='Last 90 days'?90:30); const scale=N>30?0.16:1;
  if(USAGE.days!==N) loadUsage(self,N);
  const U=USAGE.data;
  const SHADES=['#f2682a','#ff8a4c','#ff9a66','#d9561c','#c2410c','#ffb98a','#8a5a44','#5c4e47'];
  const eps=U?[...new Set(U.range.daily.flatMap(r=>Object.keys(r.perEndpoint)))]:[];
  const PCOL=eps.map((k,i)=>[(U.labels&&U.labels[k])||k,SHADES[i%SHADES.length],k]); // every endpoint that spent credits in the range, so the chart adds up to the headline
  const days=(U?U.range.daily:[]).map(r=>({d:new Date(r.day+'T00:00:00Z'),vals:PCOL.map(p=>r.perEndpoint[p[2]]||0)}));
  const vis=PCOL.map((p,i)=>!S.hidden[p[0]]);
  const totals=days.map(d=>d.vals.reduce((a,v,k)=>a+(vis[k]?v:0),0)); const mx=Math.max(...totals,10)*1.08;
  const cols=days.map((d,i)=>({op:S.hot===null||S.hot===i?1:0.55,segs:d.vals.map((v,k)=>({h:vis[k]?(v/mx*100):0,bg:PCOL[k][1]})),enter:()=>{ if(S.hot!==i) set({hot:i}); },leave:()=>set({hot:null})}));
  const n=days.length; const hot=S.hot; let tip={left:0,tx:0,date:'',rows:[],total:''}; if(hot!==null&&days[hot]){ const l=(hot+0.5)/n*100; tip={left:l.toFixed(1),tx:l>70?-105:(l<30?5:-50),date:days[hot].d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),rows:days[hot].vals.map((v,k)=>({n:PCOL[k][0],v:fmt(v),sw:PCOL[k][1]})),total:fmt(days[hot].vals.reduce((a,b)=>a+b,0))}; }
  const yTop=mx<100?Math.max(10,Math.ceil(mx/10)*10):Math.round(mx/100)*100; const yAxis=[yTop,Math.round(yTop*2/3),Math.round(yTop/3),0].map(v=>({l:fmt(v)}));
  const xi=n?[0,Math.floor(n/4),Math.floor(n/2),Math.floor(n*3/4),n-1]:[]; const xAxis=xi.map(i=>({l:days[i].d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})}));
  const sumAll=totals.reduce((a,b)=>a+b,0); const fld=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:(e.target.type==='checkbox'?e.target.checked:(e.target.type==='range'?Number(e.target.value):e.target.value))})});
  const cfg=S.provs.find(p=>p.id===S.cfgId); const dr=S.cdraft||cfg||{name:'',cat:'',key:'',url:'',rpm:0,role:'Primary',retry:true};
  const cards=S.provs.map(p=>{ const st=STY[p.testing?'Testing':p.status]; const qc=p.q>=70?'#E6A44B':'#f2682a'; return {name:p.name,cat:p.cat,on:p.on,status:p.testing?'Testing':p.status,bg:st[0],col:st[1],lat:p.lat,ok:p.ok,role:p.role,q:p.q,qc:qc,op:p.on?1:0.6,
   flip:()=>{ set({provs:S.provs.map(x=>x.id===p.id?Object.assign({},x,{on:!x.on}):x)}); sToast(self,p.name+(p.on?' disabled':' enabled')); },
   testLabel:p.testing?'Testing…':'Test connection',test:()=>{ if(p.status==='Not connected'){ sToast(self,'Add an API key before testing'); return; } set({provs:S.provs.map(x=>x.id===p.id?Object.assign({},x,{testing:true}):x)}); setTimeout(()=>{ self.setState(s=>({provs:s.provs.map(x=>x.id===p.id?Object.assign({},x,{testing:false}):x)})); sToast(self,p.name+' responded in '+p.lat); },1100); },
   cfg:()=>set({cfgId:p.id,cdraft:Object.assign({},p),showKey:false})}; });
  const evs0=[['21 Dec, 15:58','Ad Library Observer','Latency above 1,000 ms for 20 minutes','Warning'],['21 Dec, 15:31','Ad Library Observer','Rate limited (429), retried successfully','Warning'],['21 Dec, 11:02','Web Crawler','Concurrency raised from 8 to 12','Info'],['20 Dec, 22:40','Places Index','Quota passed 60% for the day','Info'],['19 Dec, 09:12','SERP Provider','No API key configured','Info']];
  return Object.assign({},fld('range'),fld('thr'),fld('emailOn'),fld('appOn'),fld('pauseOn'),fld('addType'),fld('addName'),{
   kpis:(()=>{ if(!U) return ['Credits used today','Credits remaining today','Average per day','Projected by end of day'].map(l=>({l:l,v:'…',bar:false,s:'Loading…'})); const m=U.today; const lim=m.limit; const pct=lim?Math.min(100,m.used/lim*100):0; const pp=lim?Math.min(100,m.projected/lim*100):0;
    return [{l:'Credits used today',v:fmt(m.used),bar:!!lim,pct:pct,col:'#f2682a',s:lim?('of '+fmt(lim)+' · resets at midnight UTC'):'No daily limit set'},
     {l:'Credits remaining today',v:lim?fmt(Math.max(0,lim-m.used)):'No limit',bar:false,s:(lim?'of the daily limit · ':'')+(U.scrapier&&U.scrapier.balance!=null?'Scrapier account: '+fmt(U.scrapier.balance)+' credits':m.hoursLeft+' hours left today')},
     {l:'Average per day',v:fmt(m.avgPerDay),bar:false,s:'over the last 7 days'},
     {l:'Projected by end of day',v:fmt(m.projected),bar:!!lim,pct:pp,col:pp>=90?'#f0646b':'#E6A44B',s:lim?(Math.round(pp)+'% of the daily limit'):'at the current pace'}]; })(),
   range:S.range,rangeNote:fmt(sumAll)+' credits in the selected range, across all '+eps.length+' providers used',legend:PCOL.map((p,i)=>({n:p[0],sw:p[1],on:vis[i],col:vis[i]?'#f7f3f0':'#9a8f88',toggle:()=>set({hidden:Object.assign({},S.hidden,{[p[0]]:vis[i]})})})),
   cols:cols,gap:n>45?1:(n>14?3:8),tipOn:hot!==null&&!!days[hot],tip:tip,yAxis:yAxis,xAxis:xAxis,
   alertText:(()=>{ const m=U?U.today:null; if(!m||!m.limit) return 'No daily limit set, so no alert can fire.'; const t=S.thr/100*m.limit; if(m.used>=t) return 'The alert threshold has been reached today.'; if(!m.used) return 'No usage yet today.'; if(m.projected<t) return 'At this pace the threshold will not be reached before the limit resets at midnight UTC.'; return 'At this pace the threshold is reached today.'; })(),usedPct:(()=>{ const m=U?U.today:null; return m&&m.limit?Math.min(100,m.used/m.limit*100):0; })(),
   modules:(()=>{ const list=U?U.byModule:[]; const tot=list.reduce((a,m)=>a+m.credits,0)||1; const mx2=Math.max(...list.map(m=>m.credits),1); return list.map((m,i)=>({n:MODULE_NAMES[m.module]||m.module,v:fmt(m.credits),p:(m.credits/tot*100).toFixed(1)+'%',w:(m.credits/mx2*100).toFixed(0),bg:MOD_COLS[i%MOD_COLS.length]})); })(),
   top:(U?U.top:[]).map(r=>({n:r.name,t:r.type,v:fmt(r.credits)})),
   cards:cards,events:(U?U.events:[]).map(e=>({t:new Date(e.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),p:e.source,m:e.message,l:e.level,bg:'rgba(230,164,75,.13)',col:'#efc085'})),
   cfgOpen:!!cfg,cfg:{name:dr.name,cat:dr.cat,key:dr.key,url:dr.url,rpm:dr.rpm,role:dr.role,retry:dr.retry},keyType:S.showKey?'text':'password',flipKey:()=>set({showKey:!S.showKey}),closeCfg:()=>set({cfgId:null,cdraft:null}),
   set_ckey:(e)=>set({cdraft:Object.assign({},dr,{key:e.target.value})}),set_curl:(e)=>set({cdraft:Object.assign({},dr,{url:e.target.value})}),set_crpm:(e)=>set({cdraft:Object.assign({},dr,{rpm:e.target.value})}),set_crole:(e)=>set({cdraft:Object.assign({},dr,{role:e.target.value})}),set_cretry:(e)=>set({cdraft:Object.assign({},dr,{retry:e.target.checked})}),
   saveCfg:()=>{ const k=dr.key||''; set({provs:S.provs.map(x=>x.id===S.cfgId?Object.assign({},x,{key:k,url:dr.url,rpm:dr.rpm,role:dr.role,retry:dr.retry,status:k?(x.status==='Not connected'?'Connected':x.status):'Not connected',lat:x.lat==='—'&&k?'210 ms':x.lat}):x),cfgId:null,cdraft:null}); sToast(self,'Provider settings saved'); },
   addOpen:S.addOpen,openAdd:()=>set({addOpen:true}),closeAdd:()=>set({addOpen:false}),addProvider:()=>{ const nm=S.addName.trim(); if(!nm){ sToast(self,'Enter a display name'); return; } set({provs:S.provs.concat([{id:'p'+Date.now(),name:nm,cat:S.addType,on:true,status:'Not connected',lat:'—',ok:'—',role:'Fallback',q:0,url:'https://',rpm:60,key:'',retry:true,testing:false}]),addOpen:false,addName:''}); sToast(self,nm+' added. Open Configure to add its key.'); }
  }); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "680px" }}>
        <h1 className="h1">API Usage</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Credit consumption by provider, module and day.</div>
      </div>
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <label className="lbl" style={{ gap: "0" }}>
          <span className="sw" style={{ minWidth: "150px" }}>
            <select className="fld" aria-label="Date range" value={v.range} onChange={v.set_range} style={{ height: "34px" }}>
              <option>Last 7 days</option>
              <option>Last 30 days</option>
              <option>Last 90 days</option>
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
        <button onClick={v.exportCsv} className="btn">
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
          {" Export CSV"}
        </button>
      </div>
    </div>
    <div style={{ position: "relative", display: "flex", gap: "2px", borderBottom: "1px solid #2d2421" }}>
      <a href="/usage" className="tab" style={{ color: "#f7f3f0", borderBottom: "2px solid #ff7f45" }}>API usage</a>
      <a href="/providers" className="tab" style={{ color: "#9a8f88", borderBottom: "2px solid transparent" }}>Data providers</a>
    </div>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ fontSize: "12.5px", color: "#9a8f88" }}>{k.l}</div>
          <div className="mono" style={{ fontSize: "26px", fontWeight: "500" }}>{k.v}</div>
          {k.bar ? (
            <div style={{ height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
              <div style={{ width: `${k.pct}%`, height: "100%", background: k.col }} />
            </div>
          ) : null}
          <div className="sub" style={{ fontSize: "12px" }}>{k.s}</div>
        </div>
      ))}
    </section>
    <div style={{ position: "relative", display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <section
        className="card"
        style={{ flex: "1 1 640px", minWidth: "0", padding: "18px", display: "flex", flexDirection: "column", gap: "14px" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
          <div>
            <h2 className="h2">Daily credit consumption</h2>
            <div className="sub" style={{ marginTop: "3px" }}>{v.rangeNote}</div>
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {(v.legend || []).map((l, i1) => (
              <button
                key={i1}
                aria-pressed={l.on}
                onClick={l.toggle}
                style={{ display: "flex", alignItems: "center", gap: "7px", height: "26px", padding: "0 9px", borderRadius: "7px", border: "1px solid #2d2421", background: "#1a1514", fontSize: "12px", color: l.col }}
              >
                <span style={{ width: "8px", height: "8px", borderRadius: "2px", background: l.sw }} />
                {l.n}
              </button>
            ))}
          </div>
        </div>
        <div style={{ position: "relative", display: "flex", gap: "10px" }}>
          <div
            className="mono"
            style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "200px", fontSize: "11px", color: "#9a8f88", textAlign: "right", width: "36px" }}
          >
            {(v.yAxis || []).map((y, i1) => (
              <span key={i1}>{y.l}</span>
            ))}
          </div>
          <div style={{ position: "relative", flex: "1", height: "200px", borderBottom: "1px solid #2d2421", background: "repeating-linear-gradient(to bottom,#211b19 0 1px,transparent 1px 66.6px)" }}>
            <div style={{ position: "absolute", inset: "0", display: "flex", alignItems: "flex-end", gap: `${v.gap}px` }}>
              {(v.cols || []).map((c, i1) => (
                <div
                  key={i1}
                  onMouseEnter={c.enter}
                  onMouseLeave={c.leave}
                  style={{ flex: "1", height: "100%", display: "flex", flexDirection: "column-reverse", justifyContent: "flex-start", opacity: c.op }}
                >
                  {(c.segs || []).map((s, i2) => (
                    <div key={i2} style={{ height: `${s.h}%`, background: s.bg }} />
                  ))}
                </div>
              ))}
            </div>
            {v.tipOn ? (
              <div style={{ position: "absolute", left: `${v.tip.left}%`, top: "6px", transform: `translateX(${v.tip.tx}%)`, pointerEvents: "none", zIndex: "5", background: "#1a1514", border: "1px solid #46372f", borderRadius: "9px", padding: "9px 11px", minWidth: "150px", boxShadow: "0 10px 30px rgba(0,0,0,.55)" }}>
                <div className="mono" style={{ fontSize: "11.5px", color: "#b8aea8", marginBottom: "6px" }}>{v.tip.date}</div>
                {(v.tip.rows || []).map((r, i1) => (
                  <div key={i1} style={{ display: "flex", justifyContent: "space-between", gap: "14px", fontSize: "12px" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px", color: "#b8aea8" }}>
                      <span style={{ width: "7px", height: "7px", borderRadius: "2px", background: r.sw }} />
                      {r.n}
                    </span>
                    <span className="mono">{r.v}</span>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginTop: "6px", paddingTop: "6px", borderTop: "1px solid #352a26" }}>
                  <span>Total</span>
                  <span className="mono">{v.tip.total}</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div
          className="mono"
          style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#9a8f88", paddingLeft: "46px" }}
        >
          {(v.xAxis || []).map((x, i1) => (
            <span key={i1}>{x.l}</span>
          ))}
        </div>
      </section>
      <section
        className="card"
        style={{ flex: "0 1 340px", minWidth: "280px", padding: "18px", display: "flex", flexDirection: "column", gap: "16px" }}
      >
        <div>
          <h2 className="h2">Budget alerts</h2>
          <div className="sub" style={{ marginTop: "3px" }}>Warn the team before credits run out.</div>
        </div>
        <div className="lbl">
          <span style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Alert at usage of</span>
            <span className="mono" style={{ color: "#f7f3f0" }}>{v.thr}%</span>
          </span>
          <input type="range" min="40" max="95" step="5" value={v.thr} onChange={v.set_thr} aria-label="Alert threshold" />
          <div style={{ position: "relative", height: "6px", borderRadius: "3px", background: "#211b19", marginTop: "4px" }}>
            <div style={{ width: `${v.usedPct}%`, height: "100%", borderRadius: "3px", background: "#f2682a" }} />
            <span style={{ position: "absolute", top: "-3px", left: `${v.thr}%`, width: "2px", height: "12px", background: "#E6A44B" }} />
          </div>
          <span className="sub" style={{ fontSize: "11.5px" }}>{"Currently at "}{v.usedPct.toFixed(1)}{"%. "}{v.alertText}</span>
        </div>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ fontSize: "13px" }}>Email the administrators</span>
          <input type="checkbox" className="tg" aria-label="Email alerts" checked={v.emailOn} onChange={v.set_emailOn} />
        </label>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ fontSize: "13px" }}>In-app notification</span>
          <input type="checkbox" className="tg" aria-label="In-app alerts" checked={v.appOn} onChange={v.set_appOn} />
        </label>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", cursor: "pointer" }}>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "13px" }}>Pause scheduled tasks at 100%</span>
            <span className="sub" style={{ fontSize: "12px" }}>Prevents overage.</span>
          </span>
          <input type="checkbox" className="tg" aria-label="Pause tasks at limit" checked={v.pauseOn} onChange={v.set_pauseOn} />
        </label>
        <button
          onClick={v.saveAlerts}
          className="pri"
          style={{ height: "36px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}
        >
          Save alert settings
        </button>
      </section>
    </div>
    <div style={{ position: "relative", display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <section
        className="card"
        style={{ flex: "1 1 380px", minWidth: "0", padding: "18px", display: "flex", flexDirection: "column", gap: "14px" }}
      >
        <h2 className="h2">Usage by module</h2>
        {(v.modules || []).map((m, i1) => (
          <div key={i1} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span>{m.n}</span>
              <span className="mono" style={{ color: "#b8aea8" }}>
                {m.v}{" "}
                <span style={{ color: "#9a8f88" }}>{"· "}{m.p}</span>
              </span>
            </div>
            <div style={{ height: "5px", borderRadius: "3px", background: "#211b19", overflow: "hidden" }}>
              <div style={{ width: `${m.w}%`, height: "100%", background: m.bg }} />
            </div>
          </div>
        ))}
      </section>
      <section className="card" style={{ flex: "1 1 380px", minWidth: "0", overflow: "hidden" }}>
        <div style={{ padding: "16px 18px 12px" }}>
          <h2 className="h2">Top consumers</h2>
        </div>
        <div className="ovf">
          <table className="t" style={{ minWidth: "420px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "46%" }}>Source</th>
                <th scope="col" style={{ width: "22%" }}>Type</th>
                <th scope="col" style={{ width: "32%", textAlign: "right" }}>Credits</th>
              </tr>
            </thead>
            <tbody>
              {(v.top || []).map((r, i1) => (
                <tr key={i1} className="trh">
                  <td style={{ fontWeight: "500" }}>{r.n}</td>
                  <td style={{ color: "#b8aea8" }}>{r.t}</td>
                  <td className="mono" style={{ textAlign: "right" }}>{r.v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
