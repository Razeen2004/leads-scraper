// Generated from design/templates/15-settings.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { CountryOptions } from '../lib/countries.jsx';
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';
import { isAdmin } from '../lib/auth.js';
import { shell } from '../shell/store.js';

const SECS=['General','Lead scoring','Notifications','Security','Data & retention']; const SICO={General:'sliders','Lead scoring':'target',Notifications:'bell',Security:'shield','Data & retention':'database'};
const EV=[['searchDone','Search completed','A lead generation run has finished'],['taskFailed','Task failed','A scheduled task stopped with an error'],['creditAlert','Credit threshold reached','Usage passes your alert level'],['providerSlow','Provider degraded','A data provider is slow or unavailable'],['memberJoined','New team member joined','Someone was added to the team']];
const RET={'90 days':90,'1 year':365,'3 years':1095,'Everything':null};
const retLabel=(d)=>Object.keys(RET).find(k=>RET[k]===d)||'90 days';
// Draft values come from the server once; edits stay local until Save.
const ST={loaded:false,loading:false,server:null};
const toDraft=(s)=>({wsName:s.general.name,country:s.general.country,tz:s.general.timezone,cur:s.general.currency,datef:s.general.dateFormat,w1:s.scoring.website,w2:s.scoring.demand,w3:s.scoring.contact,thr:s.scoring.threshold,retention:retLabel(s.retentionDays),ev:EV.map(e=>s.notify[e[0]]?1:0)});
const PAGE={active:'settings',crumb:'Settings',
 state:{sec:'General',dirty:false,draft:null,pwCur:'',pwNew:'',pwRep:'',busy:false},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(!ST.loaded&&!ST.loading){ ST.loading=true; api.get('/settings').then(r=>{ ST.server=r.settings; self.setState({draft:toDraft(r.settings)}); }).catch(e=>sToast(self,e.message)).finally(()=>{ ST.loading=false; ST.loaded=true; self.setState({}); }); }
  const D=S.draft||(ST.server?toDraft(ST.server):toDraft({general:{},scoring:{website:50,demand:25,contact:25,threshold:70},notify:{},retentionDays:90}));
  const admin=isAdmin();
  const mark=(o)=>set({draft:Object.assign({},D,o),dirty:true});
  const fld=(k)=>({[k]:D[k]??'',['set_'+k]:(e)=>mark({[k]:(e.target.type==='range'?Number(e.target.value):e.target.value)})});
  const total=D.w1+D.w2+D.w3; const ok=total===100;
  const save=async()=>{ if(!admin){ sToast(self,'Only administrators can change settings'); return; } if(!ok){ sToast(self,'Scoring weights must total 100'); set({sec:'Lead scoring'}); return; } if(S.busy) return; set({busy:true});
   try{ const r=await api.put('/settings',{general:{name:D.wsName.trim()||'Workspace',country:D.country,timezone:D.tz,currency:D.cur,dateFormat:D.datef},scoring:{website:D.w1,demand:D.w2,contact:D.w3,threshold:D.thr},notify:Object.fromEntries(EV.map((e,i)=>[e[0],!!D.ev[i]])),retentionDays:RET[D.retention]}); ST.server=r.settings; shell.set({wsName:r.settings.general.name,wsList:null}); set({draft:toDraft(r.settings),dirty:false,busy:false}); sToast(self,'Settings saved'); }catch(e){ set({busy:false}); sToast(self,e.message); } };
  return Object.assign({},fld('wsName'),fld('country'),fld('tz'),fld('cur'),fld('datef'),fld('w1'),fld('w2'),fld('w3'),fld('thr'),fld('retention'),{
   pwCur:S.pwCur,set_pwCur:(e)=>set({pwCur:e.target.value}),pwNew:S.pwNew,set_pwNew:(e)=>set({pwNew:e.target.value}),pwRep:S.pwRep,set_pwRep:(e)=>set({pwRep:e.target.value}),
   changePw:async()=>{ if(S.pwNew!==S.pwRep){ sToast(self,'The new passwords do not match'); return; } if(S.pwNew.length<10){ sToast(self,'Use at least 10 characters'); return; } try{ await api.post('/auth/password',{current:S.pwCur,next:S.pwNew}); set({pwCur:'',pwNew:'',pwRep:''}); sToast(self,'Password changed'); }catch(e){ sToast(self,e.message); } },
   navItems:SECS.map(s=>({label:s,sym:'#i-'+SICO[s],cur:S.sec===s?'page':undefined,bd:S.sec===s?'#352a26':'transparent',bg:S.sec===s?'#1e1816':'transparent',col:S.sec===s?'#f7f3f0':'#b8aea8',ico:S.sec===s?'#ff9a66':'#9a8f88',pick:()=>set({sec:s})})),
   secGeneral:S.sec==='General',secScoring:S.sec==='Lead scoring',secNotif:S.sec==='Notifications',secSecurity:S.sec==='Security',secData:S.sec==='Data & retention',
   total:total,totCol:ok?'#36C98F':'#E6A44B',totNote:ok?'Ready to save':(total>100?'Reduce by '+(total-100):'Add '+(100-total)+' more'),
   wbars:[[D.w1,'#f2682a'],[D.w2,'#ff8a4c'],[D.w3,'#ff9a66']].map(b=>({w:Math.min(100,b[0]/Math.max(total,100)*100).toFixed(1),bg:b[1]})),
   normalise:()=>{ if(!total) return; const a=[D.w1,D.w2,D.w3].map(v=>Math.round(v/total*100)); a[0]+=100-a.reduce((x,y)=>x+y,0); mark({w1:a[0],w2:a[1],w3:a[2]}); },
   rescore:async()=>{ if(!admin){ sToast(self,'Only administrators can re-score'); return; } if(S.dirty){ sToast(self,'Save your changes first, then re-score'); return; } if(!window.confirm('Apply the saved weights to every lead? Lead scores will change. No credits are used.')) return; try{ const r=await api.post('/settings/rescore'); sToast(self,r.changed+' lead scores updated'); }catch(e){ sToast(self,e.message); } },
   events:EV.map((e,i)=>({n:e[1],d:e[2],app:!!D.ev[i],flipApp:()=>mark({ev:D.ev.map((x,j)=>j===i?(x?0:1):x)})})),
   exportAll:()=>{ const a=document.createElement('a'); a.href='/api/export/leads'; a.click(); },
   dirty:S.dirty,saveOp:(S.sec==='Lead scoring'&&!ok)?0.5:1,save,
   discard:()=>{ set({draft:ST.server?toDraft(ST.server):null,dirty:false}); sToast(self,'Changes discarded'); }}); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
      <h1 className="h1">Settings</h1>
      <div className="sub" style={{ fontSize: "13.5px" }}>Workspace preferences, scoring rules, alerts and security.</div>
    </div>
    <div style={{ position: "relative", display: "flex", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <nav
        aria-label="Settings sections"
        className="card"
        style={{ flex: "0 0 220px", padding: "8px", display: "flex", flexDirection: "column", gap: "2px" }}
      >
        {(v.navItems || []).map((n, i1) => (
          <button
            key={i1}
            onClick={n.pick}
            aria-current={n.cur}
            className="nav"
            style={{ display: "flex", alignItems: "center", gap: "10px", height: "36px", padding: "0 10px", borderRadius: "8px", fontSize: "13.5px", border: `1px solid ${n.bd}`, background: n.bg, color: n.col }}
          >
            <span style={{ display: "flex", color: n.ico }}>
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
                <use href={n.sym} />
              </svg>
            </span>
            {n.label}
          </button>
        ))}
      </nav>
      <div style={{ flex: "1 1 560px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px", maxWidth: "820px" }}>
        {v.secGeneral ? (
          <section className="card">
            <div style={{ padding: "18px 20px 6px" }}>
              <h2 className="h2" style={{ fontSize: "17px" }}>General</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Identity and regional defaults for everyone in the workspace.</div>
            </div>
            <div style={{ padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: "16px" }}>
              <label className="lbl">
                Workspace name
                <input className="fld" value={v.wsName} onChange={v.set_wsName} />
              </label>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "16px" }}>
                <label className="lbl">
                  Default country
                  <span className="sw">
                    <select className="fld" value={v.country} onChange={v.set_country}>
                      <CountryOptions />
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
                  Time zone
                  <span className="sw">
                    <select className="fld" value={v.tz} onChange={v.set_tz}>
                      <option>Europe/London (UTC+0)</option>
                      <option>America/New_York (UTC−5)</option>
                      <option>Asia/Dubai (UTC+4)</option>
                      <option>Asia/Karachi (UTC+5)</option>
                      <option>Australia/Sydney (UTC+11)</option>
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
                  Currency
                  <span className="sw">
                    <select className="fld" value={v.cur} onChange={v.set_cur}>
                      <option>GBP (£)</option>
                      <option>USD ($)</option>
                      <option>EUR (€)</option>
                      <option>AUD (A$)</option>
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
                  Date format
                  <span className="sw">
                    <select className="fld" value={v.datef} onChange={v.set_datef}>
                      <option>21 Dec 2026</option>
                      <option>12/21/2026</option>
                      <option>2026-12-21</option>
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
              </div>
            </div>
          </section>
        ) : null}
        {v.secScoring ? (
          <section className="card">
            <div style={{ padding: "18px 20px 6px" }}>
              <h2 className="h2" style={{ fontSize: "17px" }}>Lead scoring</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Choose how much each signal contributes. Weights must total 100. Advertising activity is not part of the score yet.</div>
            </div>
            <div style={{ padding: "4px 20px 20px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 0", borderBottom: "1px solid #211b19" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: "13.5px" }}>Website weakness</span>
                    <span className="sub" style={{ fontSize: "12px" }}>No website of its own, or a low audit health score</span>
                  </span>
                  <span className="mono" style={{ fontSize: "15px" }}>{v.w1}</span>
                </div>
                <input type="range" min="0" max="70" step="5" value={v.w1} onChange={v.set_w1} aria-label="Website weakness" />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 0", borderBottom: "1px solid #211b19" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: "13.5px" }}>Local demand</span>
                    <span className="sub" style={{ fontSize: "12px" }}>20 or more reviews, and a rating under 4</span>
                  </span>
                  <span className="mono" style={{ fontSize: "15px" }}>{v.w2}</span>
                </div>
                <input type="range" min="0" max="70" step="5" value={v.w2} onChange={v.set_w2} aria-label="Local demand" />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 0", borderBottom: "1px solid #211b19" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: "13.5px" }}>Contact completeness</span>
                    <span className="sub" style={{ fontSize: "12px" }}>A listed phone number and a found email</span>
                  </span>
                  <span className="mono" style={{ fontSize: "15px" }}>{v.w3}</span>
                </div>
                <input type="range" min="0" max="70" step="5" value={v.w3} onChange={v.set_w3} aria-label="Contact completeness" />
              </div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "14px 0 4px" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: v.totCol }}>
                  <span className="dot" style={{ background: v.totCol }} />
                  <span className="mono">{"Total "}{v.total}{" / 100"}</span>
                  <span className="sub" style={{ fontSize: "12px" }}>{v.totNote}</span>
                </span>
                <span style={{ display: "flex", gap: "8px" }}><button onClick={v.normalise} className="btn">Normalise to 100</button><button onClick={v.rescore} className="btn">Re-score all leads</button></span>
              </div>
              <div style={{ height: "8px", borderRadius: "4px", overflow: "hidden", display: "flex", background: "#211b19", marginTop: "8px" }}>
                {(v.wbars || []).map((b, i1) => (
                  <span key={i1} style={{ width: `${b.w}%`, background: b.bg }} />
                ))}
              </div>
              <div style={{ marginTop: "6px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 0", borderBottom: "1px solid #211b19" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: "13.5px" }}>High-priority threshold</span>
                      <span className="sub" style={{ fontSize: "12px" }}>Leads at or above this score are tagged High priority</span>
                    </span>
                    <span className="mono" style={{ fontSize: "15px" }}>{v.thr}</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="95"
                    step="5"
                    value={v.thr}
                    onChange={v.set_thr}
                    aria-label="High-priority threshold"
                  />
                </div>
              </div>
            </div>
          </section>
        ) : null}
        {v.secNotif ? (
          <section className="card">
            <div style={{ padding: "18px 20px 6px" }}>
              <h2 className="h2" style={{ fontSize: "17px" }}>Notifications</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Choose which events appear in Notifications. This app does not send email.</div>
            </div>
            <div className="ovf" style={{ padding: "6px 20px 18px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13.5px", minWidth: "420px" }}>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      style={{ textAlign: "left", fontWeight: "500", fontSize: "12px", color: "#9a8f88", padding: "8px 0", borderBottom: "1px solid #2d2421" }}
                    >
                      Event
                    </th>
                    <th
                      scope="col"
                      style={{ fontWeight: "500", fontSize: "12px", color: "#9a8f88", padding: "8px 0", borderBottom: "1px solid #2d2421", width: "90px", textAlign: "center" }}
                    >
                      In-app
                    </th>
                                      </tr>
                </thead>
                <tbody>
                  {(v.events || []).map((e, i1) => (
                    <tr key={i1}>
                      <td style={{ padding: "12px 0", borderBottom: "1px solid #211b19" }}>
                        <span style={{ display: "flex", flexDirection: "column" }}>
                          <span>{e.n}</span>
                          <span className="sub" style={{ fontSize: "12px" }}>{e.d}</span>
                        </span>
                      </td>
                      <td style={{ textAlign: "center", borderBottom: "1px solid #211b19" }}>
                        <input type="checkbox" className="tg" aria-label={`${e.n} in-app`} checked={e.app} onChange={e.flipApp} />
                      </td>
                                          </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
        {v.secSecurity ? (
          <section className="card">
            <div style={{ padding: "18px 20px 6px" }}>
              <h2 className="h2" style={{ fontSize: "17px" }}>Security</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Change your own password. Sessions last 7 days.</div>
            </div>
            <div style={{ padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: "16px", maxWidth: "420px" }}>
              <label className="lbl">
                Current password
                <input className="fld" type="password" autoComplete="current-password" value={v.pwCur} onChange={v.set_pwCur} />
              </label>
              <label className="lbl">
                New password
                <input className="fld" type="password" autoComplete="new-password" value={v.pwNew} onChange={v.set_pwNew} />
                <span className="sub" style={{ fontSize: "12px" }}>At least 10 characters.</span>
              </label>
              <label className="lbl">
                Repeat new password
                <input className="fld" type="password" autoComplete="new-password" value={v.pwRep} onChange={v.set_pwRep} />
              </label>
              <button onClick={v.changePw} className="pri" style={{ alignSelf: "flex-start", height: "34px", padding: "0 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}>Change password</button>
              <div className="sub" style={{ fontSize: "12px", borderTop: "1px solid #211b19", paddingTop: "12px" }}>Two-factor sign-in, an IP allow-list and personal API tokens are not available yet.</div>
            </div>
          </section>
        ) : null}
        {v.secData ? (
          <>
            <section className="card">
              <div style={{ padding: "18px 20px 6px" }}>
                <h2 className="h2" style={{ fontSize: "17px" }}>Data and retention</h2>
                <div className="sub" style={{ marginTop: "3px" }}>How much history the app shows, and getting your data out.</div>
              </div>
              <div style={{ padding: "12px 20px 20px", display: "flex", flexDirection: "column", gap: "16px" }}>
                <label className="lbl">
                  Show activity history for
                  <span className="sw">
                    <select className="fld" value={v.retention} onChange={v.set_retention}>
                      <option>90 days</option>
                      <option>1 year</option>
                      <option>3 years</option>
                      <option>Everything</option>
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
                  <span className="sub" style={{ fontSize: "12px" }}>How far back Activity Logs reaches. Nothing is deleted.</span>
                </label>
                                <div style={{ display: "flex", gap: "8px" }}>
                  <button onClick={v.exportAll} className="btn">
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
                    {" Export all leads (CSV)"}
                  </button>
                </div>
              </div>
            </section>
                      </>
        ) : null}
        {v.dirty ? (
          <div
            role="status"
            style={{ position: "sticky", bottom: "16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "12px 16px", borderRadius: "12px", background: "#1e1816", border: "1px solid #46372f", boxShadow: "0 12px 40px rgba(0,0,0,.6)" }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
              <span className="dot" style={{ background: "#E6A44B" }} />
              You have unsaved changes
            </span>
            <span style={{ display: "flex", gap: "8px" }}>
              <button onClick={v.discard} className="btn">Discard</button>
              <button
                onClick={v.save}
                className="pri"
                style={{ height: "34px", padding: "0 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", opacity: v.saveOp }}
              >
                Save changes
              </button>
            </span>
          </div>
        ) : null}
      </div>
    </div>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
