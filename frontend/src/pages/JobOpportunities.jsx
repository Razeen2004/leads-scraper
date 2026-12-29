// Generated from design/templates/07-jobs.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { CountryOptions } from '../lib/countries.jsx';
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, sToast, TINTS, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

// Postings come from the jobs engine (Indeed and LinkedIn). A search costs 10 credits per source.
// Indeed gives no posting date, so those rows show "—" and only appear under "Any time".
const JB={ list:[], loaded:false, loading:false };
function loadJobs(self){ if(JB.loading) return; JB.loading=true; api.get('/jobs/postings').then(r=>{ JB.list=r.postings; }).catch(e=>sToast(self,e.message)).finally(()=>{ JB.loading=false; JB.loaded=true; self.setState({}); }); }
const catOf=(t)=>{ t=String(t||'').toLowerCase(); if(/\b(marketing|seo|brand|content|social media|growth|advertis|ppc|digital|copywrit|communications)\b/.test(t)) return 'Marketing'; if(/\b(web|design|designer|front.?end|ux|ui|wordpress|shopify|developer|webmaster)\b/.test(t)) return 'Web and design'; if(/\b(sales|business development|account executive|sdr|bdr|account manager)\b/.test(t)) return 'Sales'; return 'Other'; };
const PAGE={active:'jobs',crumb:'Job Opportunities',
 state:{q:'',cat:'All roles',age:'Any time',added:{},busy:false,fQuery:'',fLoc:'',fCountry:'Any country',fSrc:{indeed:true,linkedin:true}},
 vals(self,S){ const set=(o)=>self.setState(o); const q=S.q.trim().toLowerCase(); const lim={'Any time':99999,'Last 7 days':7,'Last 30 days':30}[S.age];
  if(!JB.loaded) loadJobs(self);
  const JOBS=JB.list.map(j=>({...j,cat:catOf(j.title),days:j.posted==null?null:j.posted}));
  const list=JOBS.filter(j=>(S.cat==='All roles'||j.cat===S.cat)&&(S.age==='Any time'||(j.days!=null&&j.days<=lim))&&(!q||((j.company||'')+' '+(j.title||'')).toLowerCase().includes(q)));
  const sig={Strong:['rgba(54,201,143,.12)','#5fd6a8'],Medium:['rgba(230,164,75,.11)','#efc085'],Light:['rgba(184,174,168,.1)','#d2c9c3']};
  const signal=(j)=>j.cat==='Other'?'Light':(j.openings>=2?'Strong':'Medium');
  const chosen=Object.keys(S.fSrc).filter(k=>S.fSrc[k]); const est=chosen.length*10;
  const search=async()=>{ if(S.busy) return; const query=S.fQuery.trim(); if(query.length<2){ sToast(self,'Enter a role to search for, e.g. marketing manager'); return; } if(!chosen.length){ sToast(self,'Pick at least one source'); return; }
   set({busy:true});
   try{ const {run}=await api.post('/engines/jobs/runs',{input:{query,location:[S.fLoc.trim(),S.fCountry==='Any country'?'':S.fCountry].filter(Boolean).join(', '),sources:chosen,pages:1},budget:est,label:query});
    let r; for(let i=0;i<60;i++){ await new Promise(x=>setTimeout(x,2000)); r=await api.get('/engines/runs/'+run.id); if(!['QUEUED','RUNNING'].includes(r.run.status)) break; }
    if(r.run.status==='FAILED') sToast(self,r.run.note||'Search failed. No credits were charged.'); else sToast(self,'Found '+(r.run.summary.jobs||0)+' postings'+(r.run.spent?' · '+r.run.spent+' credits':''));
    JB.loaded=false; set({busy:false}); }
   catch(e){ set({busy:false}); sToast(self,e.message); } };
  return {q:S.q,set_q:(e)=>set({q:e.target.value}),cat:S.cat,set_cat:(e)=>set({cat:e.target.value}),age:S.age,set_age:(e)=>set({age:e.target.value}),count:list.length,empty:list.length===0,
   fQuery:S.fQuery,set_fQuery:(e)=>set({fQuery:e.target.value}),fCountry:S.fCountry,set_fCountry:(e)=>set({fCountry:e.target.value}),fLoc:S.fLoc,set_fLoc:(e)=>set({fLoc:e.target.value}),fKey:(e)=>{ if(e.key==='Enter') search(); },
   fSrcs:[['indeed','Indeed'],['linkedin','LinkedIn']].map(([k,l])=>({label:l,on:!!S.fSrc[k],bg:S.fSrc[k]?'#3a2418':'transparent',col:S.fSrc[k]?'#f7f3f0':'#9a8f88',pick:()=>set({fSrc:{...S.fSrc,[k]:!S.fSrc[k]}})})),
   search,searchLabel:S.busy?'Searching…':'Search jobs',cost:est+' credits',
   kpis:[{label:'Open postings',value:String(JOBS.length),sub:'From your job searches'},{label:'Companies hiring repeatedly',value:String(new Set(JOBS.filter(j=>j.openings>=2).map(j=>j.company)).size),sub:'2 or more openings found'},{label:'Added as leads',value:String(Object.keys(S.added).filter(k=>S.added[k]).length),sub:'From this page'}],
   rows:list.map((j,i)=>{ const tt=TINTS[i%TINTS.length]; const on=!!S.added[j.company]; const sg=signal(j); return {co:j.company,loc:j.location||'—',role:j.title,cat:j.cat,src:j.source==='linkedin'?'LinkedIn':'Indeed',posted:j.days==null?'—':(j.days<=1?'Yesterday':j.days+' days ago'),sig:sg,sbg:sig[sg][0],scol:sig[sg][1],ini:iniOf(j.company||'?'),tbg:tt[0],tcol:tt[1],tbd:tt[2],addLabel:on?'Added':'Add as lead',acol:on?'#5fd6a8':'#f7f3f0',
    add:async()=>{ if(on) return; try{ const r=await api.post('/jobs/leads',{company:j.company,website:j.website||undefined,location:j.location||undefined,score:j.companyScore||50,titles:JOBS.filter(x=>x.company===j.company).map(x=>x.title)}); set({added:Object.assign({},S.added,{[j.company]:true})}); sToast(self,r.added?j.company+' added to Lead Generation':j.company+' is already a lead'); }catch(e){ sToast(self,e.message); } }}; })}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "680px" }}>
        <h1 className="h1">Job Opportunities</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>
          Businesses hiring for marketing, web and sales roles. A hiring post is a sign they are investing in growth.
        </div>
      </div>
    </div>
    <section aria-label="Search jobs" className="card" style={{ position: "relative", padding: "14px 16px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
      <input className="fld" aria-label="Role to search" placeholder="Role, e.g. marketing manager" value={v.fQuery} onChange={v.set_fQuery} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 200px" }} />
      <input className="fld" aria-label="Location" placeholder="Location, e.g. Austin, TX" value={v.fLoc} onChange={v.set_fLoc} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 180px" }} />
      <select className="fld" aria-label="Country" value={v.fCountry} onChange={v.set_fCountry} style={{ height: "36px", width: "190px" }}><CountryOptions any="Any country" /></select>
      <div className="seg" role="group" aria-label="Sources">
        {(v.fSrcs || []).map((p, i1) => (
          <button key={i1} aria-pressed={p.on} onClick={p.pick} style={{ background: p.bg, color: p.col }}>{p.label}</button>
        ))}
      </div>
      <button onClick={v.search} className="pri" style={{ height: "36px" }}>{v.searchLabel}</button>
      <span className="mono sub" style={{ fontSize: "12px" }}>{v.cost}</span>
    </section>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <span className="sub" style={{ fontSize: "13px" }}>{k.label}</span>
          <span className="mono" style={{ fontSize: "28px", letterSpacing: "-.02em" }}>{k.value}</span>
          <span className="sub" style={{ fontSize: "12px" }}>{k.sub}</span>
        </div>
      ))}
    </section>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", padding: "12px 14px", borderBottom: "1px solid #2d2421" }}>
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
            placeholder="Search company or role"
            aria-label="Search jobs"
            style={{ height: "32px", paddingLeft: "32px" }}
          />
        </label>
        <span className="sw" style={{ width: "170px" }}>
          <select
            className="fld"
            aria-label="Role type"
            value={v.cat}
            onChange={v.set_cat}
            style={{ height: "32px", fontSize: "12.5px" }}
          >
            <option>All roles</option>
            <option>Marketing</option>
            <option>Web and design</option>
            <option>Sales</option>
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
        <span className="sw" style={{ width: "150px" }}>
          <select
            className="fld"
            aria-label="Posted"
            value={v.age}
            onChange={v.set_age}
            style={{ height: "32px", fontSize: "12.5px" }}
          >
            <option>Any time</option>
            <option>Last 7 days</option>
            <option>Last 30 days</option>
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
        <span className="mono sub" style={{ marginLeft: "auto" }}>{v.count}{" postings"}</span>
      </div>
      <div className="ovf">
        <table className="t" style={{ minWidth: "860px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "30%" }}>Company</th>
              <th scope="col" style={{ width: "26%" }}>Role</th>
              <th scope="col" style={{ width: "12%" }}>Posted</th>
              <th scope="col" style={{ width: "14%" }}>Signal</th>
              <th scope="col" style={{ width: "18%" }}>
                <br />
              </th>
            </tr>
          </thead>
          <tbody>
            {(v.rows || []).map((j, i1) => (
              <tr key={i1} className="trh">
                <td>
                  <span style={{ display: "flex", alignItems: "center", gap: "11px" }}>
                    <span style={{ width: "32px", height: "32px", borderRadius: "8px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "600", background: j.tbg, color: j.tcol, border: `1px solid ${j.tbd}` }}>
                      {j.ini}
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", minWidth: "0" }}>
                      <span style={{ fontWeight: "500" }}>{j.co}</span>
                      <span className="sub" style={{ fontSize: "12px" }}>{j.loc}</span>
                    </span>
                  </span>
                </td>
                <td>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <span>{j.role}</span>
                    <span className="sub" style={{ fontSize: "12px" }}>{j.cat}{" · "}{j.src}</span>
                  </span>
                </td>
                <td style={{ color: "#b8aea8" }}>{j.posted}</td>
                <td>
                  <span className="pill" style={{ background: j.sbg, color: j.scol }}>{j.sig}</span>
                </td>
                <td>
                  <span style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      onClick={j.add}
                      className="btn"
                      style={{ height: "28px", fontSize: "12px", padding: "0 10px", color: j.acol }}
                    >
                      {j.addLabel}
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.empty ? (
          <div style={{ padding: "44px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>No postings yet, or none match these filters. Search for a role above.</div>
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
