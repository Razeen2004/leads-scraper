// Generated from design/templates/03-leads (shell part).html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import SidebarCredits from './SidebarCredits.jsx';
import { getUser, roleLabel, initials } from '../lib/auth.js';
import GlobalSearch from './GlobalSearch.jsx';
import { Fragment } from 'react';
import { cssObj, noop } from '../dc/runtime.jsx';

// Sidebar, header, page frame, shared menus and toast. Each page supplies its <main> content and its own overlays.
export default function Layout({ v, main, overlays }) {
  return (
    <>
      <div style={{ flex: "1 1 0", minWidth: "0", display: "flex", flexDirection: "column", position: "relative" }}>
        <header
          className="hdr"
          style={{ height: "56px", flex: "none", display: "flex", alignItems: "center", gap: "16px", padding: "0 28px", borderBottom: "1px solid #211b19", background: "rgba(10,8,7,.82)", position: "relative" }}
        >
          <button
            className="hamb"
            aria-label="Open navigation"
            onClick={v.openMnav}
            style={{ width: "34px", height: "34px", borderRadius: "8px", border: "1px solid #2d2421", background: "#141010", alignItems: "center", justifyContent: "center", color: "#b8aea8", flex: "none" }}
          >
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
              <use href="#i-menu" />
            </svg>
          </button>
          <nav
            className="bc"
            aria-label="Breadcrumb"
            style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#9a8f88" }}
          >
            <span>{v.crumbGroup}</span>
            <span style={{ color: "#46372f" }}>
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
                <use href="#i-chevron-right" />
              </svg>
            </span>
            <span style={{ color: "#f7f3f0", fontWeight: "500" }}>{v.crumb}</span>
          </nav>
          <div className="sp" style={{ flex: "1" }} />
          <GlobalSearch />
          <div style={{ position: "relative" }}>
            <button
              aria-label="Notifications"
              onClick={v.menuNotif}
              className="hv"
              style={{ position: "relative", width: "34px", height: "34px", borderRadius: "8px", border: "1px solid #2d2421", background: "#141010", display: "flex", alignItems: "center", justifyContent: "center", color: "#b8aea8" }}
            >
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
                <use href="#i-bell" />
              </svg>
              {v.hasUnread ? (<span style={{ position: "absolute", top: "7px", right: "8px", width: "7px", height: "7px", borderRadius: "50%", background: "#ff7f45", boxShadow: "0 0 0 2px #141010" }} />) : null}
            </button>
            {v.notifOpen ? (
              <div
                className="menu"
                role="menu"
                style={{ position: "absolute", right: "0", top: "42px", width: "340px", maxWidth: "calc(100vw - 24px)", background: "#1a1514", border: "1px solid #352a26", borderRadius: "12px", zIndex: "60", boxShadow: "0 16px 48px rgba(0,0,0,.6)", overflow: "hidden" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid #2d2421", fontSize: "13px", fontWeight: "500" }}>
                  <span>Notifications</span>
                  <button onClick={v.markRead} style={{ fontSize: "12px", color: "#ff9a66" }}>Mark all read</button>
                </div>
                {(v.notifs || []).map((n, i1) => (
                  <div key={i1} style={{ display: "flex", gap: "10px", padding: "11px 14px", borderBottom: "1px solid #211b19" }}>
                    <span style={{ width: "6px", height: "6px", borderRadius: "50%", marginTop: "6px", flex: "none", background: n.dot }} />
                    <span style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <span style={{ fontSize: "13px" }}>{n.t}</span>
                      <span className="mono" style={{ fontSize: "11px", color: "#9a8f88" }}>{n.when}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div style={{ position: "relative" }}>
            <button
              aria-label="Help"
              onClick={v.menuHelp}
              className="hv"
              style={{ width: "34px", height: "34px", borderRadius: "8px", border: "1px solid #2d2421", background: "#141010", display: "flex", alignItems: "center", justifyContent: "center", color: "#b8aea8" }}
            >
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
                <use href="#i-help-circle" />
              </svg>
            </button>
            {v.helpOpen ? (
              <div
                className="menu"
                role="menu"
                style={{ position: "absolute", right: "0", top: "42px", width: "210px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 16px 40px rgba(0,0,0,.55)" }}
              >
                {(v.helpItems || []).map((h, i1) => (
                  <button
                    key={i1}
                    role="menuitem"
                    onClick={h.go}
                    className="mi"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "7px", fontSize: "13px", color: "#b8aea8" }}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </header>
        <main
          className="pm"
          style={{ padding: "24px 28px 40px", display: "flex", flexDirection: "column", gap: "20px", position: "relative" }}
        >
          {main}
        </main>
      </div>
      {v.menuOpen ? (
        <div onClick={v.closeMenu} style={{ position: "fixed", inset: "0", zIndex: "50" }} />
      ) : null}
      {overlays}
      {v.toastOn ? (
        <div
          role="status"
          className="menu"
          style={{ position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)", zIndex: "120", display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px 10px 12px", borderRadius: "10px", background: "#1e1816", border: "1px solid #46372f", boxShadow: "0 12px 40px rgba(0,0,0,.6)", fontSize: "13px" }}
        >
          <span style={{ color: "#36C98F", display: "flex" }}>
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
              <use href="#i-check-circle" />
            </svg>
          </span>
          <span>{v.toastMsg}</span>
        </div>
      ) : null}
    </>
  );
}
