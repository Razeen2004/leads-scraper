// Generated from design/templates/14-team.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { api } from '../lib/api.js';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, sToast, TINTS, pageComponent } from '../shell/shared.js';

const ROLES=['Administrator','Manager','Analyst','Viewer'];
const PERMS=[['View leads and reports','Browse results, audits and ads',[1,1,1,1]],['Run searches and audits','Spend credits on discovery',[1,1,1,0]],['Export data','Download CSV, XLSX and JSON',[1,1,1,0]],['Manage tasks and schedules','Create and edit automated runs',[1,1,0,0]],['Manage data providers','Add keys and change priorities',[1,0,0,0]],['View billing and credits','See plan and invoices',[1,1,0,0]],['Manage team and roles','Invite, suspend and remove',[1,0,0,0]]];
const NOTES={Administrator:'Full access, including providers, billing and team management.',Manager:'Can run searches, manage tasks and export. Cannot change providers or billing settings.',Analyst:'Can run searches and audits and export results. Cannot manage tasks.',Viewer:'Read-only access to leads, audits and advertising data.'};
const ROLE_LABEL={ADMIN:'Administrator',MANAGER:'Manager',ANALYST:'Analyst',VIEWER:'Viewer'};
const ROLE_CODE=Object.fromEntries(Object.entries(ROLE_LABEL).map(([k,v])=>[v,k]));
const TEAM={ loaded:false, loading:false, me:null, members:[] };
function ago(d){ if(!d) return 'Never'; const m=Math.round((Date.now()-new Date(d))/60000); if(m<2) return 'Now'; if(m<60) return m+' minutes ago'; const h=Math.round(m/60); if(h<24) return h+' hours ago'; return Math.round(h/24)+' days ago'; }
function loadTeam(self){ if(TEAM.loading) return; TEAM.loading=true; Promise.all([api.get('/users'),api.get('/auth/me')]).then(([u,m])=>{ TEAM.me=m.user.id; TEAM.members=u.users.map(x=>({id:x.id,name:x.name,email:x.email,role:ROLE_LABEL[x.role],status:x.active?'Active':'Suspended',leads:x.assignedLeads,last:ago(x.lastActive)})); }).catch(e=>sToast(self,e.message)).finally(()=>{ TEAM.loading=false; TEAM.loaded=true; self.setState({}); }); }
const genPass=()=>{ const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; const b=new Uint32Array(14); crypto.getRandomValues(b); return Array.from(b,x=>c[x%c.length]).join(''); };
const PAGE={active:'team',crumb:'Team Members',
 state:{tab:'Members',q:'',roleF:'All roles',iname:'',ipass:'',perms:PERMS.map(p=>p[2].slice()),permDirty:false,invites:[],invOpen:false,iemail:'',irole:'Analyst',ishare:true,iTouched:false},
 vals(self,S){ const set=(o)=>self.setState(o); const q=S.q.trim().toLowerCase(); if(!TEAM.loaded) loadTeam(self); const MEMBERS=TEAM.members;
  const list=MEMBERS.filter(m=>(S.roleF==='All roles'||m.role===S.roleF)&&(!q||(m.name+' '+m.email).toLowerCase().includes(q)));
  const members=list.map(m=>{ const i=MEMBERS.indexOf(m); const tt=TINTS[i%TINTS.length]; const st=m.status==='Active'?['rgba(54,201,143,.12)','#5fd6a8']:['rgba(240,100,107,.14)','#f58a90']; const you=m.id===TEAM.me;
   return {name:m.name,email:m.email,role:m.role,status:m.status,stBg:st[0],stCol:st[1],leads:m.leads,last:m.last,ini:iniOf(m.name),tbg:tt[0],tcol:tt[1],tbd:tt[2],you:you,rop:you?0.45:1,
    setRole:async(e)=>{ if(you){ sToast(self,'You cannot change your own role'); return; } const role=e.target.value; try{ await api.patch('/users/'+m.id,{role:ROLE_CODE[role]}); m.role=role; self.setState({}); sToast(self,m.name+' is now '+role); }catch(err){ sToast(self,err.message); } },
    suspendLabel:m.status==='Suspended'?'Restore':'Suspend',suspend:async()=>{ if(you){ sToast(self,'You cannot suspend yourself'); return; } const active=m.status==='Suspended'; try{ await api.patch('/users/'+m.id,{active}); m.status=active?'Active':'Suspended'; self.setState({}); sToast(self,m.name+(active?' restored':' suspended')); }catch(err){ sToast(self,err.message); } }}; });
  const seats=MEMBERS.filter(m=>m.status==='Active').length;
  const email=S.iemail.trim(); const emailBad=S.iTouched&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  const fld=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:(e.target.type==='checkbox'?e.target.checked:e.target.value)})});
  const perms=PERMS.map((p,pi)=>({n:p[0],d:p[1],cells:ROLES.map((r,ri)=>{ return {on:S.perms[pi][ri]===1,lock:true,op:0.85,label:p[0]+' for '+r,flip:noop}; })}));
  return Object.assign({},fld('q'),fld('roleF'),fld('iemail'),fld('iname'),fld('ipass'),fld('irole'),fld('ishare'),{
   seatText:seats+' active member'+(seats===1?'':'s'),seatPct:Math.min(100,seats*10),
   tabs:[['Members',MEMBERS.length],['Roles & permissions',ROLES.length]].map(t=>({label:t[0],n:t[1],on:S.tab===t[0],col:S.tab===t[0]?'#f7f3f0':'#9a8f88',bd:S.tab===t[0]?'#ff7f45':'transparent',pick:()=>set({tab:t[0]})})),
   tabMembers:S.tab==='Members',tabRoles:S.tab==='Roles & permissions',tabInvites:S.tab==='Pending invites',
   members:members,noMembers:members.length===0,roleHeads:ROLES.map(r=>({n:r})),perms:perms,permOp:S.permDirty?1:0.5,
   invites:S.invites.map(i=>({email:i.email,role:i.role,sent:i.sent,resend:()=>sToast(self,'Invitation resent to '+i.email),revoke:()=>{ set({invites:S.invites.filter(x=>x.id!==i.id)}); sToast(self,'Invitation revoked'); }})),noInvites:S.invites.length===0,
   invOpen:S.invOpen,openInvite:()=>set({invOpen:true,iTouched:false,iemail:'',iname:'',ipass:genPass()}),closeInvite:()=>set({invOpen:false}),emailBad:emailBad,emailBd:emailBad?'#F0646B':'#2d2421',roleNote:NOTES[S.irole],
   sendInvite:async()=>{ if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ set({iTouched:true}); return; } if(!S.iname.trim()){ sToast(self,'Enter the member’s name'); return; } if(S.ipass.length<10){ sToast(self,'Password must be at least 10 characters'); return; }
    const body={email:email,name:S.iname.trim(),role:ROLE_CODE[S.irole],password:S.ipass};
    try{ let r; try{ r=await api.post('/users',body); }catch(e1){ if(e1.status===409&&e1.body&&e1.body.exists&&window.confirm('Someone with this email already has an account. Add them to this workspace? Their role and password stay as they are.')) r=await api.post('/users',{...body,addExisting:true}); else throw e1; } TEAM.loaded=false; set({invOpen:false,tab:'Members'}); sToast(self,r.added?r.user.name+' added to this workspace.':S.iname.trim()+' added. Share the password with them securely.'); }catch(err){ sToast(self,err.message+(err.body&&err.body.issues?': '+err.body.issues.map(i=>i.message).join(', '):'')); } }
  }); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">Team Members</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Manage who can access the workspace and what they can do.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "5px", minWidth: "130px" }}>
          <span className="mono sub" style={{ fontSize: "12px" }}>{v.seatText}</span>
          <span style={{ height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
            <span style={{ display: "block", width: `${v.seatPct}%`, height: "100%", background: "#f2682a" }} />
          </span>
        </div>
        <button
          onClick={v.openInvite}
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
            <use href="#i-user-plus" />
          </svg>
          {" Add member"}
        </button>
      </div>
    </div>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", padding: "0 12px", borderBottom: "1px solid #2d2421" }}>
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
        {v.tabMembers ? (
          <div style={{ display: "flex", gap: "8px", padding: "6px 0" }}>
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
                value={v.q}
                onChange={v.set_q}
                placeholder="Search members"
                aria-label="Search members"
                style={{ width: "200px", height: "32px", paddingLeft: "30px" }}
              />
            </label>
            <span className="sw">
              <select
                className="fld"
                aria-label="Filter by role"
                value={v.roleF}
                onChange={v.set_roleF}
                style={{ height: "32px", width: "140px" }}
              >
                <option>All roles</option>
                <option>Administrator</option>
                <option>Manager</option>
                <option>Analyst</option>
                <option>Viewer</option>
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
        ) : null}
      </div>
      {v.tabMembers ? (
        <div className="ovf">
          <table className="t" style={{ minWidth: "820px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "30%" }}>Member</th>
                <th scope="col" style={{ width: "17%" }}>Role</th>
                <th scope="col" style={{ width: "12%" }}>Status</th>
                <th scope="col" style={{ width: "12%" }}>Leads owned</th>
                <th scope="col" style={{ width: "17%" }}>Last active</th>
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
                      <span style={{ width: "34px", height: "34px", borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", fontWeight: "600", background: m.tbg, color: m.tcol, border: `1px solid ${m.tbd}` }}>
                        {m.ini}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: "0" }}>
                        <span style={{ fontSize: "13.5px", fontWeight: "500" }}>
                          {m.name}
                          {m.you ? (
                            <>
                              {' '}
                              <span className="sub" style={{ fontSize: "11.5px" }}>(you)</span>
                            </>
                          ) : null}
                        </span>
                        <span className="mono" style={{ fontSize: "11.5px", color: "#9a8f88" }}>{m.email}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <span className="sw" style={{ width: "138px" }}>
                      <select
                        className="fld"
                        aria-label={`Role for ${m.name}`}
                        value={m.role}
                        onChange={m.setRole}
                        style={{ height: "30px", fontSize: "12.5px", opacity: m.rop }}
                      >
                        <option>Administrator</option>
                        <option>Manager</option>
                        <option>Analyst</option>
                        <option>Viewer</option>
                      </select>
                      <span className="swi">
                        <svg
                          className="i"
                          width="13"
                          height="13"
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
                  </td>
                  <td>
                    <span className="pill" style={{ background: m.stBg, color: m.stCol }}>
                      <span className="dot" style={{ background: m.stCol }} />
                      {m.status}
                    </span>
                  </td>
                  <td className="mono">{m.leads}</td>
                  <td style={{ color: "#b8aea8" }}>{m.last}</td>
                  <td>
                    <span style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button
                        onClick={m.suspend}
                        className="btn"
                        style={{ height: "28px", fontSize: "12px", padding: "0 10px", opacity: m.rop }}
                      >
                        {m.suspendLabel}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {v.noMembers ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>No members match.</div>
          ) : null}
        </div>
      ) : null}
      {v.tabRoles ? (
        <>
          <div className="ovf">
            <table className="t" style={{ minWidth: "640px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "40%" }}>Permission</th>
                  {(v.roleHeads || []).map((h, i1) => (
                    <th key={i1} scope="col" style={{ width: "15%", textAlign: "center" }}>{h.n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(v.perms || []).map((p, i1) => (
                  <tr key={i1} className="trh">
                    <td>
                      <span style={{ display: "flex", flexDirection: "column" }}>
                        <span style={{ fontSize: "13.5px" }}>{p.n}</span>
                        <span className="sub" style={{ fontSize: "11.5px" }}>{p.d}</span>
                      </span>
                    </td>
                    {(p.cells || []).map((c, i2) => (
                      <td key={i2} style={{ textAlign: "center" }}>
                        <input
                          type="checkbox"
                          className="chk"
                          aria-label={c.label}
                          checked={c.on}
                          disabled={c.lock}
                          onChange={c.flip}
                          style={{ opacity: c.op }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", padding: "12px 16px", borderTop: "1px solid #2d2421" }}>
            <span className="sub">Permissions are fixed per role and enforced by the server. Change someone&rsquo;s role from the Members tab.</span>
          </div>
        </>
      ) : null}
      {v.tabInvites ? (
        <div className="ovf">
          <table className="t" style={{ minWidth: "600px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "38%" }}>Email</th>
                <th scope="col" style={{ width: "18%" }}>Role</th>
                <th scope="col" style={{ width: "22%" }}>Sent</th>
                <th scope="col" style={{ width: "22%" }}>
                  <br />
                </th>
              </tr>
            </thead>
            <tbody>
              {(v.invites || []).map((i, i1) => (
                <tr key={i1} className="trh">
                  <td className="mono" style={{ fontSize: "12.5px" }}>{i.email}</td>
                  <td>{i.role}</td>
                  <td style={{ color: "#b8aea8" }}>{i.sent}</td>
                  <td>
                    <span style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                      <button onClick={i.resend} className="btn" style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}>Resend</button>
                      <button
                        onClick={i.revoke}
                        className="btn"
                        style={{ height: "28px", fontSize: "12px", padding: "0 10px", color: "#f58a90" }}
                      >
                        Revoke
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {v.noInvites ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>No pending invitations.</div>
          ) : null}
        </div>
      ) : null}
    </section>
  </>
);

const renderOverlays = (v) => (
  <>
    {v.invOpen ? (
      <>
        <div
          onClick={v.closeInvite}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.62)", zIndex: "70", animation: "fd .2s ease-out" }}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add member"
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: "min(500px,calc(100vw - 32px))", background: "#141010", border: "1px solid #352a26", borderRadius: "14px", zIndex: "80", boxShadow: "0 30px 80px rgba(0,0,0,.65)", animation: "pop .18s ease-out" }}
        >
          <div style={{ padding: "18px 20px 12px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <h2 className="h2" style={{ fontSize: "18px" }}>Add a member</h2>
              <div className="sub" style={{ marginTop: "3px" }}>Creates the account right away. No email is sent.</div>
            </div>
            <button aria-label="Close" onClick={v.closeInvite} className="ib">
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
          <div style={{ padding: "8px 20px 20px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <label className="lbl">
              Full name
              <input className="fld" type="text" value={v.iname} onChange={v.set_iname} placeholder="Jane Smith" />
            </label>
            <label className="lbl">
              Work email
              <input
                className="fld"
                type="email"
                value={v.iemail}
                onChange={v.set_iemail}
                placeholder="name@company.com"
                aria-invalid={v.emailBad}
                style={{ borderColor: v.emailBd }}
              />
              {v.emailBad ? (
                <span style={{ color: "#f58a90", fontSize: "12px" }}>Enter a valid email address.</span>
              ) : null}
            </label>
            <label className="lbl">
              Role
              <span className="sw">
                <select className="fld" value={v.irole} onChange={v.set_irole}>
                  <option>Manager</option>
                  <option>Analyst</option>
                  <option>Viewer</option>
                  <option>Administrator</option>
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
            <div style={{ padding: "11px 13px", borderRadius: "9px", background: "#0e0c0b", border: "1px solid #211b19", fontSize: "12.5px", color: "#b8aea8", lineHeight: "1.5" }}>
              {v.roleNote}
            </div>
            <label className="lbl">
              Temporary password
              <input className="fld mono" type="text" value={v.ipass} onChange={v.set_ipass} autoComplete="off" />
              <span className="sub" style={{ fontSize: "12px" }}>No email is sent. Give this password to the member yourself.</span>
            </label>
          </div>
          <div style={{ padding: "14px 20px", borderTop: "1px solid #2d2421", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button onClick={v.closeInvite} className="btn">Cancel</button>
            <button
              onClick={v.sendInvite}
              className="pri"
              style={{ height: "34px", padding: "0 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}
            >
              Add member
            </button>
          </div>
        </div>
      </>
    ) : null}
  </>
);

export default createPage(Component, renderMain, renderOverlays);
