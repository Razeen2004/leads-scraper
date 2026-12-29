// Generated from design/templates/11-notifications.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';
import { shell } from '../shell/store.js';
import { ago, loadNotifs, markAllRead } from '../shell/notifs.js';

const KIND={search:['#ffae85','rgba(242,104,42,.14)','#i-target','Search'],alert:['#efc085','rgba(230,164,75,.11)','#i-gauge','Alert'],task:['#f58a90','rgba(240,100,107,.14)','#i-clock','Alert'],lead:['#5fd6a8','rgba(54,201,143,.12)','#i-user-plus','Activity'],provider:['#efc085','rgba(230,164,75,.11)','#i-database','Alert'],team:['#ffc09a','rgba(255,138,76,.15)','#i-users','Activity']};
const PAGE={active:'notifications',crumb:'Notifications',
 state:{tab:'All'},
 vals(self,S){ const set=(o)=>self.setState(o);
  const list=shell.get().notifs;
  const flt=(t)=>list.filter(n=>t==='All'||(t==='Unread'?!n.read:(KIND[n.kind]||KIND.alert)[3]==='Alert'));
  const items=flt(S.tab).map(n=>{ const k=KIND[n.kind]||KIND.alert; return {title:n.title,body:n.body,when:ago(n.createdAt),href:n.href||'/notifications',cta:n.cta||'Open',unread:!n.read,fw:n.read?400:500,bg:n.read?'transparent':'rgba(242,104,42,.04)',ibg:k[1],icol:k[0],sym:k[2],
   dismiss:async()=>{ try{ await api.del('/notifications/'+n.id); await loadNotifs(); sToast(self,'Notification dismissed'); }catch(e){ sToast(self,e.message); } }}; });
  const unread=list.filter(n=>!n.read).length;
  return {items:items,empty:items.length===0,readOp:unread?1:0.45,readAll:async()=>{ if(!unread){ sToast(self,'Nothing to mark as read'); return; } await markAllRead(); sToast(self,'All notifications marked as read'); },
   tabs:['All','Unread','Alerts'].map(t=>({label:t,n:flt(t).length,on:S.tab===t,col:S.tab===t?'#f7f3f0':'#9a8f88',bd:S.tab===t?'#ff7f45':'transparent',pick:()=>set({tab:t})}))}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "660px" }}>
        <h1 className="h1">Notifications</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Alerts from searches, tasks, providers and your team.</div>
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <a href="/settings" className="btn">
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
            <use href="#i-settings" />
          </svg>
          {" Preferences"}
        </a>
        <button onClick={v.readAll} className="btn" style={{ opacity: v.readOp }}>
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
            <use href="#i-check" />
          </svg>
          {" Mark all read"}
        </button>
      </div>
    </div>
    <section className="card" style={{ position: "relative", overflow: "hidden", maxWidth: "880px", width: "100%" }}>
      <div role="tablist" style={{ display: "flex", gap: "2px", padding: "0 12px", borderBottom: "1px solid #2d2421" }}>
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
      {(v.items || []).map((n, i1) => (
        <div
          key={i1}
          style={{ display: "flex", gap: "14px", padding: "14px 16px", borderBottom: "1px solid #211b19", background: n.bg }}
        >
          <span style={{ width: "34px", height: "34px", borderRadius: "9px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: n.ibg, color: n.icol }}>
            <svg
              className="i"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href={n.sym} />
            </svg>
          </span>
          <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "14px", fontWeight: n.fw }}>{n.title}</span>
              {n.unread ? (
                <span className="dot" style={{ background: "#ff7f45" }} />
              ) : null}
            </span>
            <span style={{ fontSize: "13px", color: "#b8aea8", lineHeight: "1.5" }}>{n.body}</span>
            <span className="mono sub" style={{ fontSize: "11.5px" }}>{n.when}</span>
          </span>
          <span style={{ display: "flex", gap: "6px", alignItems: "flex-start", flex: "none" }}>
            <a href={n.href} className="btn" style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}>{n.cta}</a>
            <button aria-label="Dismiss" onClick={n.dismiss} className="ib" style={{ width: "28px", height: "28px" }}>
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
                <use href="#i-x" />
              </svg>
            </button>
          </span>
        </div>
      ))}
      {v.empty ? (
        <div style={{ padding: "56px 20px", textAlign: "center", color: "#9a8f88", fontSize: "13px" }}>You are all caught up.</div>
      ) : null}
    </section>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
