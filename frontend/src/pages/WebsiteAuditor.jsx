// Generated from design/templates/04-auditor.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { api } from '../lib/api.js';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { scSty, sToast, pageComponent } from '../shell/shared.js';

// Audits come from the backend (Scrapier seo-audit-tool, homepage). It returns pass/fail checks, so there are
// SEO and Technical scores but no Lighthouse performance, accessibility or Core Web Vitals numbers yet.
const AUD={ list:[], detail:{}, loaded:false, loading:false };
const colOf=(v)=>v==null?'#5c4e47':(v<50?'#F0646B':(v<75?'#E6A44B':'#36C98F'));
const bgOf=(v)=>v<50?'rgba(240,100,107,.14)':(v<75?'rgba(230,164,75,.13)':'rgba(54,201,143,.12)');
const ago=(d)=>{ const m=Math.round((Date.now()-new Date(d))/60000); if(m<2) return 'Just now'; if(m<60) return m+' min ago'; const h=Math.round(m/60); if(h<24) return h+' h ago'; return Math.round(h/24)+' days ago'; };
function loadList(self){ if(AUD.loading) return; AUD.loading=true; api.get('/audits').then(r=>{ AUD.list=r.audits; }).catch(e=>sToast(self,e.message)).finally(()=>{ AUD.loading=false; AUD.loaded=true; self.setState({}); }); }
function loadDetail(self,id){ if(AUD.detail[id]) return; AUD.detail[id]={loading:true}; api.get('/audits/'+id).then(r=>{ AUD.detail[id]=r.audit; }).catch(e=>{ delete AUD.detail[id]; sToast(self,e.message); }).finally(()=>self.setState({})); }
const esc=(t)=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SEVO={Critical:0,Warning:1,Improvement:2};
const sorted=(d)=>d.issues.slice().sort((a,b)=>SEVO[a.severity]-SEVO[b.severity]);
const reportText=(d)=>['Website audit: '+d.domain,'Health '+d.health+'/100 · SEO '+d.seo+' · Technical '+d.tech,'',...sorted(d).map(i=>'['+i.severity+'] '+i.title+' - '+i.fix),'','Opportunities:',...d.opportunities.map(o=>'- '+o.title+' ('+o.fit+'% fit)')].join('\n');
// Opens as a printable page; the browser's Print dialog saves it as PDF. Everything is escaped because audit text comes from the audited site.
const reportHtml=(d)=>'<!doctype html><meta charset="utf-8"><title>Audit '+esc(d.domain)+'</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:760px;margin:32px auto;color:#111}h1{margin:0}h2{margin-top:28px;border-bottom:1px solid #ccc;padding-bottom:4px}.s{display:flex;gap:24px;margin:12px 0}.s b{font-size:26px;display:block}.i{margin:10px 0;padding:8px 12px;border-left:4px solid #ccc}.Critical{border-color:#d33}.Warning{border-color:#e90}.Improvement{border-color:#38a}small{color:#555}</style><h1>'+esc(d.domain)+'</h1><small>'+esc(d.url)+' · '+new Date(d.createdAt).toLocaleString()+'</small><div class="s"><div><b>'+d.health+'</b>Health</div><div><b>'+d.seo+'</b>SEO</div><div><b>'+d.tech+'</b>Technical</div></div><h2>Findings</h2>'+sorted(d).map(i=>'<div class="i '+esc(i.severity)+'"><strong>'+esc(i.severity)+': '+esc(i.title)+'</strong><br>'+esc(i.detail)+'<br><small>Fix: '+esc(i.fix)+'</small></div>').join('')+'<h2>Opportunities</h2>'+d.opportunities.map(o=>'<div class="i"><strong>'+esc(o.title)+'</strong> ('+o.fit+'% fit)<br>'+esc(o.detail)+'</div>').join('');
const PAGE={active:'auditor',crumb:'Website Auditor',
 state:{urlErr:'',url:'',sel:null,tab:'All',sev:'All',running:false,prog:0,runUrl:''},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(!AUD.loaded) loadList(self);
  const selId=S.sel||(AUD.list[0]&&AUD.list[0].id); if(selId) loadDetail(self,selId);
  const d=selId&&AUD.detail[selId]&&!AUD.detail[selId].loading?AUD.detail[selId]:null;
  const issuesAll=d?d.issues:[]; const opps0=d?d.opportunities:[];
  const tabs=[['All','All'],['seo','SEO'],['tech','Technical']];
  const sevOrder={Critical:0,Warning:1,Improvement:2};
  const inTab=(x)=>S.tab==='All'||x.cat===S.tab; const inSev=(x)=>S.sev==='All'||x.severity===S.sev;
  const issues=issuesAll.filter(x=>inTab(x)&&inSev(x)).slice().sort((a,b)=>sevOrder[a.severity]-sevOrder[b.severity]).map(x=>({sev:x.severity,t:x.title,d:x.detail,fix:x.fix,pages:x.count>1?x.count+' items':'Homepage',evidence:x.evidence,bg:x.severity==='Critical'?'rgba(240,100,107,.14)':(x.severity==='Warning'?'rgba(230,164,75,.14)':'rgba(242,104,42,.14)'),col:x.severity==='Critical'?'#f58a90':(x.severity==='Warning'?'#efc085':'#ffae85')}));
  const cats=[['SEO',d?d.seo:null,'Search visibility'],['Technical',d?d.tech:null,'Security and setup'],['Performance',null,'Needs PageSpeed data'],['Accessibility',null,'Not measured yet']].map(c=>({l:c[0],v:c[1]==null?'—':c[1],note:c[2],col:colOf(c[1]),dash:((c[1]||0)/100*113).toFixed(1)}));
  const opps=opps0.map(o=>({t:o.title,d:o.detail,fit:o.fit,col:o.fit>=70?'#ff9a66':'#9a8f88'}));
  const steps=['Fetching the page','Checking SEO','Checking technical setup','Scoring the findings','Saving the report'].map((l,i)=>{ const done=S.prog>=(i+1)*20; const act=!done&&S.prog>=i*20; return {label:l,col:done?'#5fd6a8':(act?'#f7f3f0':'#9a8f88'),dot:done?'#36C98F':(act?'#ff7f45':'#46372f')}; });
  const start=async(url)=>{ if(S.running) return; const u=(url||S.url||'').trim().replace(/^https?:\/\//,'').replace(/\/.*$/,''); if(!u){ set({urlErr:'Enter a website address, for example example.com'}); return; }
   if(!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(:\d+)?$/i.test(u)){ set({urlErr:'That does not look like a website address. Use a form like example.com or https://example.com/page.'}); return; }
   set({running:true,prog:5,runUrl:u}); let p=5; const t=setInterval(()=>{ p=Math.min(90,p+(p<60?6:2)); self.setState({prog:p}); },700);
   try{ const {audit}=await api.post('/audits',{url:u}); AUD.detail[audit.id]=audit; AUD.list=[{id:audit.id,domain:audit.domain,url:audit.url,health:audit.health,createdAt:audit.createdAt}].concat(AUD.list); clearInterval(t); self.setState({running:false,prog:0,url:'',sel:audit.id,tab:'All',sev:'All'}); sToast(self,'Audit complete for '+u); }
   catch(e){ clearInterval(t); self.setState({running:false,prog:0}); sToast(self,e.message); } };
  const overall=d?d.health:0;
  return Object.assign({},{url:S.url,urlErr:S.urlErr,set_url:(e)=>set({url:e.target.value,urlErr:''}),urlKey:(e)=>{ if(e.key==='Enter') start(); },runAudit:()=>start(),runLabel:S.running?'Auditing…':'Run audit',running:S.running,prog:S.prog,runUrl:S.runUrl,steps:steps,
   histCount:AUD.list.length+(AUD.list.length===1?' site':' sites'),history:AUD.list.map(a=>{ const on=a.id===selId; const col=colOf(a.health); return {name:a.domain,domain:a.url.replace(/^https?:\/\//,''),when:ago(a.createdAt),score:a.health,cur:on?'true':undefined,bg:on?'#181312':'transparent',bar:on?'#ff7f45':'transparent',sb:bgOf(a.health),sc:col,sd:'transparent',pick:()=>set({sel:a.id,tab:'All',sev:'All'})}; }),
   cur:{name:d?d.domain:'No audits yet',domain:d?d.url.replace(/^https?:\/\//,''):'Enter a website address above',when:d?ago(d.createdAt).toLowerCase():'never',score:d?overall:'—',col:d?colOf(overall):'#5c4e47',dash:(overall/100*352).toFixed(1),grade:!d?'':(overall>=75?'Healthy':(overall>=50?'Needs work':'Critical'))},
   cats:cats,
   tabs:tabs.map(t=>({label:t[1],n:t[0]==='All'?issuesAll.length:issuesAll.filter(x=>x.cat===t[0]).length,on:S.tab===t[0],col:S.tab===t[0]?'#f7f3f0':'#9a8f88',bd:S.tab===t[0]?'#ff7f45':'transparent',pick:()=>set({tab:t[0]})})),
   sevs:['All','Critical','Warning','Improvement'].map(s=>({label:s,bg:S.sev===s?'#3a2418':'transparent',col:S.sev===s?'#f7f3f0':'#9a8f88',pick:()=>set({sev:s})})),
   issues:issues,noIssues:issues.length===0,opps:opps,
   reAudit:()=>{ if(d) start(d.url); },
   shareReport:async()=>{ if(!d){ sToast(self,'Run an audit first'); return; } try{ await navigator.clipboard.writeText(reportText(d)); sToast(self,'Summary copied. Paste it into an email or chat.'); }catch{ sToast(self,'Could not copy. Your browser blocked clipboard access.'); } },
   exportPdf:()=>{ if(!d){ sToast(self,'Run an audit first'); return; } const w=window.open('','_blank'); if(!w){ sToast(self,'Allow pop-ups to export the report'); return; } w.document.write(reportHtml(d)); w.document.close(); w.focus(); setTimeout(()=>w.print(),300); },
   addLead:async()=>{ if(!d) return; try{ const r=await api.post('/leads/from-company',{source:'audits',company:d.domain,website:d.url}); sToast(self,r.added?d.domain+' added to Lead Generation':d.domain+' is already a lead'); }catch(e){ sToast(self,e.message); } }}); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">Website Auditor</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>
          Audit a website's SEO and technical health, then turn the findings into a service pitch.
        </div>
      </div>
    </div>
    <section
      className="card"
      style={{ position: "relative", padding: "14px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}
    >
      <label style={{ position: "relative", flex: "1 1 360px", display: "flex", alignItems: "center" }}>
        <span style={{ position: "absolute", left: "12px", color: "#9a8f88", display: "flex" }}>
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
            <use href="#i-globe" />
          </svg>
        </span>
        <input
          className="fld"
          value={v.url}
          onChange={v.set_url}
          onKeyDown={v.urlKey}
          placeholder="Enter a website address, e.g. example.com"
          aria-label="Website address"
          aria-invalid={v.urlErr ? "true" : undefined}
          style={{ height: "40px", paddingLeft: "36px", fontSize: "14px", borderColor: v.urlErr ? "#f0646b" : undefined }}
        />
        {v.urlErr ? <span role="alert" style={{ position: "absolute", left: "2px", top: "44px", fontSize: "12px", color: "#f58a90", whiteSpace: "nowrap" }}>{v.urlErr}</span> : null}
      </label>
      <button
        onClick={v.runAudit}
        className="pri"
        style={{ height: "40px", padding: "0 18px", borderRadius: "8px", fontSize: "13.5px", fontWeight: "500", display: "flex", alignItems: "center", gap: "7px" }}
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
          <use href="#i-scan" />
        </svg>
        {" "}{v.runLabel}
      </button>
      <span className="mono sub" style={{ fontSize: "12px" }}>10 credits per audit</span>
    </section>
    {v.running ? (
      <section className="card" role="status" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 className="h2">{"Auditing "}{v.runUrl}</h2>
          <span className="mono" style={{ fontSize: "13px" }}>{v.prog}%</span>
        </div>
        <div style={{ height: "4px", borderRadius: "3px", background: "#211b19", overflow: "hidden" }}>
          <div style={{ width: `${v.prog}%`, height: "100%", background: "linear-gradient(90deg,#f2682a,#ff9a66)", transition: "width .25s" }} />
        </div>
        <div style={{ display: "flex", gap: "18px", flexWrap: "wrap" }}>
          {(v.steps || []).map((s, i1) => (
            <span key={i1} style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12.5px", color: s.col }}>
              <span className="dot" style={{ background: s.dot }} />
              {s.label}
            </span>
          ))}
        </div>
      </section>
    ) : null}
    <div style={{ position: "relative", display: "flex", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <aside className="card" aria-label="Recent audits" style={{ flex: "0 0 290px", maxWidth: "100%", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 16px" }}>
          <h2 className="h2">Recent audits</h2>
          <span className="mono sub">{v.histCount}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid #211b19" }}>
          {(v.history || []).map((h, i1) => (
            <button
              key={i1}
              onClick={h.pick}
              aria-current={h.cur}
              className="cardh"
              style={{ display: "flex", alignItems: "center", gap: "10px", padding: "11px 16px", borderBottom: "1px solid #211b19", background: h.bg, boxShadow: `inset 2px 0 0 ${h.bar}` }}
            >
              <span
                className="mono pill"
                style={{ width: "34px", justifyContent: "center", background: h.sb, color: h.sc, border: `1px solid ${h.sd}` }}
              >
                {h.score}
              </span>
              <span style={{ display: "flex", flexDirection: "column", minWidth: "0", flex: "1" }}>
                <span style={{ fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.name}</span>
                <span
                  className="mono sub"
                  style={{ fontSize: "11px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                >
                  {h.domain}{" · "}{h.when}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      <div style={{ flex: "1 1 640px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
        <section className="card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: "19px", fontWeight: "500", letterSpacing: "-.015em" }}>{v.cur.name}</div>
              <div className="mono" style={{ fontSize: "12.5px", color: "#ff9a66", marginTop: "2px" }}>
                {v.cur.domain}{" "}
                <span style={{ color: "#9a8f88" }}>{"· audited "}{v.cur.when}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button onClick={v.reAudit} className="btn">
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
                  <use href="#i-refresh-cw" />
                </svg>
                {" Re-audit"}
              </button>
              <button onClick={v.shareReport} className="btn">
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
                  <use href="#i-external" />
                </svg>
                {" Copy summary"}
              </button>
              <button onClick={v.exportPdf} className="btn">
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
                  <use href="#i-file-text" />
                </svg>
                {" PDF"}
              </button>
            </div>
          </div>
          <div style={{ display: "flex", gap: "28px", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ position: "relative", width: "128px", height: "128px", flex: "none" }}>
              <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
                <circle cx="64" cy="64" r="56" fill="none" stroke="#211b19" strokeWidth="8" />
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  fill="none"
                  stroke={v.cur.col}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${v.cur.dash} 352`}
                  transform="rotate(-90 64 64)"
                  style={{ transition: "stroke-dasharray .5s" }}
                />
              </svg>
              <div style={{ position: "absolute", inset: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <span className="mono" style={{ fontSize: "34px", fontWeight: "500", color: v.cur.col, lineHeight: "1" }}>{v.cur.score}</span>
                <span className="sub" style={{ fontSize: "11.5px", marginTop: "3px" }}>{v.cur.grade}</span>
              </div>
            </div>
            <div style={{ flex: "1 1 380px", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: "12px" }}>
              {(v.cats || []).map((c, i1) => (
                <div
                  key={i1}
                  style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px", borderRadius: "10px", background: "#0e0c0b", border: "1px solid #211b19" }}
                >
                  <div style={{ position: "relative", width: "44px", height: "44px", flex: "none" }}>
                    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
                      <circle cx="22" cy="22" r="18" fill="none" stroke="#211b19" strokeWidth="4" />
                      <circle
                        cx="22"
                        cy="22"
                        r="18"
                        fill="none"
                        stroke={c.col}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={`${c.dash} 113`}
                        transform="rotate(-90 22 22)"
                      />
                    </svg>
                    <span
                      className="mono"
                      style={{ position: "absolute", inset: "0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px" }}
                    >
                      {c.v}
                    </span>
                  </div>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: "13px" }}>{c.l}</span>
                    <span className="sub" style={{ fontSize: "11.5px" }}>{c.note}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section aria-label="Core Web Vitals" className="card" style={{ padding: "14px 16px", fontSize: "13px", color: "#b8aea8" }}>
          Performance, accessibility and Core Web Vitals are not measured yet. Scrapier's audit checks SEO and technical setup; speed scores need Google PageSpeed Insights, which is the next addition.
        </section>
        <div style={{ display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
          <section className="card" style={{ flex: "1 1 520px", minWidth: "0", overflow: "hidden" }}>
            <div style={{ padding: "0 16px", borderBottom: "1px solid #2d2421", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              <div role="tablist" style={{ display: "flex", gap: "2px" }}>
                {(v.tabs || []).map((t, i1) => (
                  <button
                    key={i1}
                    role="tab"
                    aria-selected={t.on}
                    onClick={t.pick}
                    className="tab"
                    style={{ color: t.col, borderBottom: `2px solid ${t.bd}` }}
                  >
                    {t.label}{" "}
                    <span className="mono" style={{ fontSize: "11px", opacity: ".7" }}>{t.n}</span>
                  </button>
                ))}
              </div>
              <div className="seg" style={{ margin: "6px 0" }}>
                {(v.sevs || []).map((s, i1) => (
                  <button key={i1} onClick={s.pick} style={{ background: s.bg, color: s.col }}>{s.label}</button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {(v.issues || []).map((i, i1) => (
                <div key={i1} style={{ display: "flex", gap: "14px", padding: "14px 16px", borderBottom: "1px solid #211b19" }}>
                  <span style={{ marginTop: "2px", width: "26px", height: "26px", borderRadius: "7px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: i.bg, color: i.col }}>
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
                      <use href="#i-alert" />
                    </svg>
                  </span>
                  <div style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "13.5px", fontWeight: "500" }}>{i.t}</span>
                      <span className="pill" style={{ height: "19px", fontSize: "11px", background: i.bg, color: i.col }}>{i.sev}</span>
                    </div>
                    <div style={{ fontSize: "13px", color: "#b8aea8" }}>{i.d}</div>
                    <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", fontSize: "12px", color: "#9a8f88" }}>
                      <span>
                        {"Fix: "}
                        <span style={{ color: "#b8aea8" }}>{i.fix}</span>
                      </span>
                      <span className="mono" title={i.evidence}>{i.evidence || i.pages}</span>
                    </div>
                  </div>
                </div>
              ))}
              {v.noIssues ? (
                <div style={{ padding: "36px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>
                  No findings in this category at this severity.
                </div>
              ) : null}
            </div>
          </section>
          <section
            className="card"
            style={{ flex: "0 1 320px", minWidth: "260px", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div>
              <h2 className="h2">Sales opportunities</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Services this audit supports.</div>
            </div>
            {(v.opps || []).map((o, i1) => (
              <div
                key={i1}
                style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "11px 12px", borderRadius: "9px", background: "#0e0c0b", border: "1px solid #211b19" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                  <span>{o.t}</span>
                  <span className="mono" style={{ color: o.col }}>{o.fit}%</span>
                </div>
                <div style={{ height: "3px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
                  <div style={{ width: `${o.fit}%`, height: "100%", background: o.col }} />
                </div>
                <div className="sub" style={{ fontSize: "12px" }}>{o.d}</div>
              </div>
            ))}
            <button
              onClick={v.addLead}
              className="pri"
              style={{ height: "36px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", display: "flex", alignItems: "center", justifyContent: "center", gap: "7px", textAlign: "center" }}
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
                <use href="#i-user-plus" />
              </svg>
              {" Add to leads"}
            </button>
          </section>
        </div>
      </div>
    </div>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
