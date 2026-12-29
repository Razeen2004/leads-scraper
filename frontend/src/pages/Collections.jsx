// Generated from design/templates/02-collections.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, scSty, sToast, TINTS, STATUS_STY, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';
import { teamOptions } from '../lib/team.js';
import { toRow } from '../lib/leadRows.js';
import { shell } from '../shell/store.js';

// Collections are lists of real leads. Leads are added from Lead Generation or the Dashboard.
const COL={ list:[], loaded:false, loading:false, members:{} };
function loadCols(self){ if(COL.loading) return; COL.loading=true; api.get('/collections').then(r=>{ COL.list=r.collections; COL.members={}; }).catch(e=>sToast(self,e.message)).finally(()=>{ COL.loading=false; COL.loaded=true; self.setState({}); }); }
const PAGE_SIZE=100;
function loadMembers(self,id,more){ const cur=COL.members[id]; if(cur&&!more) return; if(cur&&cur.loading) return; const rows=cur?cur.rows:[]; COL.members[id]={...(cur||{}),rows,total:cur?.total||0,unaudited:cur?.unaudited||0,loading:true}; api.get('/collections/'+id+'/leads?limit='+PAGE_SIZE+'&offset='+rows.length).then(r=>{ COL.members[id]={rows:rows.concat(r.leads.map(toRow)),total:r.total,unaudited:r.unaudited,loading:false}; }).catch(e=>{ if(more&&cur) COL.members[id]={...cur,loading:false}; else delete COL.members[id]; sToast(self,e.message); }).finally(()=>self.setState({})); }
const ago=(t)=>{ const m=Math.round((Date.now()-new Date(t))/60000); if(m<2) return 'Just now'; if(m<60) return m+' min ago'; const h=Math.round(m/60); if(h<24) return h+' h ago'; return Math.round(h/24)+' days ago'; };
const PAGE={active:'collections',crumb:'Collections',
 state:{work:false,sel:null,newOpen:false,nname:'',ndesc:'',nTouched:false,busy:false},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(!COL.loaded) loadCols(self);
  const sel=COL.list.find(c=>c.id===S.sel)||COL.list[0]||null;
  if(sel) loadMembers(self,sel.id);
  const rows=sel?(COL.members[sel.id]?.rows||[]):[];
  const cols=COL.list.map((c,i)=>{ const tt=TINTS[i%TINTS.length]; const on=!!sel&&c.id===sel.id; return {name:c.name,desc:c.description||'No description',owner:c.user?.name||'—',ini:iniOf(c.user?.name||'?'),updated:ago(c.updatedAt),count:c._count.leads,on:on,bd:on?'#f2682a':'#2d2421',bg:on?'#171110':'#141010',tbg:tt[0],tcol:tt[1],tbd:tt[2],pick:()=>set({sel:c.id})}; });
  const members=rows.map((r,i)=>{ const tt=TINTS[i%TINTS.length]; const st=STATUS_STY[r.status]||['rgba(184,174,168,.1)','#d2c9c3']; return {name:r.name,domain:r.domain,city:[r.city,r.country&&(r.country.indexOf(' ')>0?r.country.split(' ').map(w=>w[0]).join(''):r.country)].filter(Boolean).join(', ')||'—',score:r.score,scCol:scSty(r.score)[1],ini:iniOf(r.name),tbg:tt[0],tcol:tt[1],tbd:tt[2],status:r.status,stBg:st[0],stCol:st[1],
   remove:async()=>{ try{ await api.del('/collections/'+sel.id+'/leads/'+r.id); sToast(self,r.name+' removed'); COL.loaded=false; set({}); }catch(e){ sToast(self,e.message); } }}; });
  const bad=S.nTouched&&!S.nname.trim();
  const team=teamOptions(self);
  const reloadMembers=()=>{ delete COL.members[sel.id]; set({}); };
  const bulk=async(body,msg)=>{ if(!sel||S.work) return; set({work:true}); try{ const r=await api.post('/collections/'+sel.id+'/bulk',body); sToast(self,msg+' ('+r.updated+' leads)'); reloadMembers(); }catch(e){ sToast(self,e.message); } set({work:false}); };
  const mem=sel?COL.members[sel.id]:null;
  const unaud=mem?.unaudited||0, batch=Math.min(unaud,50);
  const auditAll=async()=>{ if(!sel||S.work||!batch) return; if(!window.confirm('Audit the '+batch+' best-scoring unaudited websites'+(unaud>batch?' (of '+unaud+')':'')+'? This costs up to '+batch*10+' credits (cached audits are free).')) return; set({work:true}); let ok=0, err=''; try{ const {leads}=await api.get('/collections/'+sel.id+'/leads?unaudited=1&limit='+batch); for(const l of leads){ try{ await api.post('/leads/'+l.id+'/audit',{}); ok++; }catch(e){ err=e.message; break; } } }catch(e){ err=e.message; } sToast(self,ok+' of '+batch+' audited'+(err?'. Stopped: '+err:'')); reloadMembers(); set({work:false}); };
  const exportCol=()=>{ if(!sel||!sel._count.leads){ sToast(self,'Nothing to export'); return; } window.location.assign('/api/collections/'+sel.id+'/export.csv'); };
  return {cols:cols,hasSel:!!sel,selName:sel?sel.name:'',selCount:sel?sel._count.leads:0,members:members,noMembers:members.length===0,
   work:S.work,teamOpts:team.map(t=>({id:t.id||'none',name:t.name})),
   assignAll:(e)=>{ const id=e.target.value; e.target.value=''; if(!id) return; const t=team.find(x=>(x.id||'none')===id); bulk({assignedToId:t.id},t.id?'Assigned to '+t.name:'Unassigned'); },
   statusAll:(e)=>{ const st=e.target.value; e.target.value=''; if(st) bulk({status:st},'Status set to '+st.toLowerCase()); },
   auditAll,auditLabel:batch?'Audit '+(unaud>batch?'top '+batch+' of '+unaud:batch)+' websites · up to '+batch*10+' credits':'All websites audited',auditOff:!batch||S.work,showMore:()=>loadMembers(self,sel.id,true),hasMore:!!mem&&rows.length<(mem.total||0),moreLabel:mem?'Show more ('+Math.min(PAGE_SIZE,(mem.total||0)-rows.length)+' of '+((mem.total||0)-rows.length)+' remaining)':'',moreBusy:!!mem?.loading,
   exportCol,delCol:async()=>{ if(!sel||!window.confirm('Delete the collection “'+sel.name+'”? The leads themselves are kept.')) return; try{ await api.del('/collections/'+sel.id); sToast(self,'Collection deleted'); COL.loaded=false; set({sel:null}); }catch(e){ sToast(self,e.message); } },
   newOpen:S.newOpen,openNew:()=>set({newOpen:true,nname:'',ndesc:'',nTouched:false}),closeNew:()=>set({newOpen:false}),nname:S.nname,set_nname:(e)=>set({nname:e.target.value}),ndesc:S.ndesc,set_ndesc:(e)=>set({ndesc:e.target.value}),nBad:bad,nBd:bad?'#F0646B':'#2d2421',
   createCol:async()=>{ if(!S.nname.trim()){ set({nTouched:true}); return; } if(S.busy) return; set({busy:true}); try{ const {collection}=await api.post('/collections',{name:S.nname.trim(),description:S.ndesc.trim()}); COL.loaded=false; set({sel:collection.id,newOpen:false,busy:false}); sToast(self,'Collection created'); }catch(e){ set({busy:false}); sToast(self,e.message); } }}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">Collections</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Group leads into lists for outreach, review or hand-off to a teammate.</div>
      </div>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
      <button onClick={() => shell.set({ importOpen: true })} className="btn" style={{ height: "36px", padding: "0 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}>
        Import CSV
      </button>
      <button
        onClick={v.openNew}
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
        {" New collection"}
      </button>
      </div>
    </div>
    <section
      aria-label="Collections"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: "12px" }}
    >
      {(v.cols || []).map((c, i1) => (
        <button
          key={i1}
          onClick={c.pick}
          aria-pressed={c.on}
          className="card cardh"
          style={{ textAlign: "left", padding: "16px", display: "flex", flexDirection: "column", gap: "14px", borderColor: c.bd, background: c.bg }}
        >
          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ width: "34px", height: "34px", borderRadius: "9px", display: "flex", alignItems: "center", justifyContent: "center", background: c.tbg, color: c.tcol, border: `1px solid ${c.tbd}` }}>
              <svg
                className="i"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-folder" />
              </svg>
            </span>
            <span className="mono sub">{c.updated}</span>
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ fontSize: "15px", fontWeight: "500" }}>{c.name}</span>
            <span className="sub" style={{ fontSize: "12.5px" }}>{c.desc}</span>
          </span>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="mono" style={{ fontSize: "13px" }}>{c.count}{" leads"}</span>
            <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#9a8f88" }}>
              <span style={{ width: "20px", height: "20px", borderRadius: "50%", background: "#1e1816", border: "1px solid #352a26", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "9px", fontWeight: "600", color: "#ffe0cf" }}>
                {c.ini}
              </span>
              {c.owner}
            </span>
          </span>
        </button>
      ))}
    </section>
    {!v.hasSel ? (
      <div className="card" style={{ position: "relative", padding: "44px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>
        No collections yet. Create one, or select leads in Lead Generation and choose Add to collection.
      </div>
    ) : null}
    {v.hasSel ? (
      <section className="card" style={{ position: "relative", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "14px 16px", borderBottom: "1px solid #2d2421" }}>
          <div>
            <h2 className="h2">{v.selName}</h2>
            <div className="sub" style={{ marginTop: "2px" }}>{v.selCount}{" leads in this collection"}</div>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={v.exportCol} className="btn">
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
              {" Export"}
            </button>
            <button onClick={v.delCol} className="btn" style={{ color: "#f58a90" }}>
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
                <use href="#i-trash" />
              </svg>
              {" Delete collection"}
            </button>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", padding: "10px 18px", borderBottom: "1px solid #211b19", background: "#120e0d" }}>
          <span className="sub" style={{ fontSize: "12px" }}>{"Work this list:"}</span>
          <select className="fld" aria-label="Assign all to" defaultValue="" onChange={v.assignAll} disabled={v.work} style={{ height: "30px", width: "170px", fontSize: "12.5px" }}>
            <option value="">Assign all to…</option>
            {(v.teamOpts || []).map((t, i1) => (<option key={i1} value={t.id}>{t.name}</option>))}
          </select>
          <select className="fld" aria-label="Set status for all" defaultValue="" onChange={v.statusAll} disabled={v.work} style={{ height: "30px", width: "170px", fontSize: "12.5px" }}>
            <option value="">Set status for all…</option>
            <option value="NEW">New</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="CONTACTED">Contacted</option>
            <option value="WON">Won</option>
            <option value="LOST">Lost</option>
          </select>
          <button onClick={v.auditAll} disabled={v.auditOff} className="btn">{v.auditLabel}</button>
        </div>
        <div className="ovf">
          <table className="t" style={{ minWidth: "640px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "40%" }}>Business</th>
                <th scope="col" style={{ width: "20%" }}>Location</th>
                <th scope="col" style={{ width: "12%" }}>Score</th>
                <th scope="col" style={{ width: "16%" }}>Status</th>
                <th scope="col" style={{ width: "12%" }}>
                  <br />
                </th>
              </tr>
            </thead>
            <tbody>
              {(v.members || []).map((m, i1) => (
                <tr key={i1} className="trh">
                  <td>
                    <span style={{ display: "flex", alignItems: "center", gap: "11px" }}>
                      <span style={{ width: "32px", height: "32px", borderRadius: "8px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "600", background: m.tbg, color: m.tcol, border: `1px solid ${m.tbd}` }}>
                        {m.ini}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: "0" }}>
                        <span style={{ fontWeight: "500" }}>{m.name}</span>
                        <span className="mono sub" style={{ fontSize: "11.5px" }}>{m.domain}</span>
                      </span>
                    </span>
                  </td>
                  <td style={{ color: "#b8aea8" }}>{m.city}</td>
                  <td className="mono" style={{ color: m.scCol }}>{m.score}</td>
                  <td>
                    <span className="pill" style={{ background: m.stBg, color: m.stCol }}>{m.status}</span>
                  </td>
                  <td>
                    <span style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button onClick={m.remove} className="btn" style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}>Remove</button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {v.hasMore ? (
            <div style={{ padding: "14px", textAlign: "center" }}>
              <button onClick={v.showMore} disabled={v.moreBusy} className="btn">{v.moreBusy ? "Loading…" : v.moreLabel}</button>
            </div>
          ) : null}
          {v.noMembers ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>
              This collection is empty. Add leads from Lead Generation.
            </div>
          ) : null}
        </div>
      </section>
    ) : null}
  </>
);

const renderOverlays = (v) => (
  <>
    {v.newOpen ? (
      <>
        <div
          onClick={v.closeNew}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.62)", zIndex: "70", animation: "fd .2s ease-out" }}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New collection"
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: "min(460px,calc(100vw - 32px))", background: "#141010", border: "1px solid #352a26", borderRadius: "14px", zIndex: "80", boxShadow: "0 30px 80px rgba(0,0,0,.65)", animation: "pop .18s ease-out" }}
        >
          <div style={{ padding: "18px 20px 12px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <h2 className="h2" style={{ fontSize: "18px" }}>New collection</h2>
            <button aria-label="Close" onClick={v.closeNew} className="ib">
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
          <div style={{ padding: "8px 20px 20px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <label className="lbl">
              Name
              <input
                className="fld"
                value={v.nname}
                onChange={v.set_nname}
                placeholder="e.g. Q1 outreach"
                aria-invalid={v.nBad}
                style={{ borderColor: v.nBd }}
              />
              {v.nBad ? (
                <span style={{ color: "#f58a90", fontSize: "12px" }}>Give the collection a name.</span>
              ) : null}
            </label>
            <label className="lbl">
              Description
              <input className="fld" value={v.ndesc} onChange={v.set_ndesc} placeholder="Optional" />
            </label>
          </div>
          <div style={{ padding: "14px 20px", borderTop: "1px solid #2d2421", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button onClick={v.closeNew} className="btn">Cancel</button>
            <button
              onClick={v.createCol}
              className="pri"
              style={{ height: "34px", padding: "0 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}
            >
              Create
            </button>
          </div>
        </div>
      </>
    ) : null}
  </>
);

export default createPage(Component, renderMain, renderOverlays);
