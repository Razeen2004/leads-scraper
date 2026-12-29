// The sidebar. It is mounted once by AppShell and stays mounted while pages change, so its scroll position,
// collapsed state and open menus are never reset by navigation.
import { Fragment, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import SidebarCredits from './SidebarCredits.jsx';
import { getUser, roleLabel, initials } from '../lib/auth.js';
import { api } from '../lib/api.js';
import { cssObj, noop } from '../dc/runtime.jsx';
import { NAV, LINKS } from './shared.js';
import { shell, useShell } from './store.js';

const ACTIVE = Object.fromEntries(Object.entries(LINKS).map(([id, path]) => [path, id]));

export default function Sidebar() {
  const S = useShell();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = ACTIVE[pathname];
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [wsErr, setWsErr] = useState('');
  const loadWs = () => api.get('/workspaces').then((r) => {
    const cur = r.workspaces.find((w) => w.id === r.active);
    shell.set({ wsList: r.workspaces, wsActive: r.active, ...(cur ? { wsName: cur.name } : {}) });
  }).catch(() => {});
  useEffect(() => { if (!S.wsList) loadWs(); }, [S.wsList]);
  const me = getUser();
  const canCreate = me && ['ADMIN', 'MANAGER'].includes(me.role);
  // Everything on screen is per workspace, so after switching or creating one the app reloads to drop cached pages.
  const enter = async (id) => { await api.post('/workspaces/switch', { id }); window.location.assign('/'); };
  const create = async () => {
    setWsErr('');
    try { await api.post('/workspaces', { name: newName }); window.location.assign('/'); } catch (e) { setWsErr(e.message); }
  };
  const wsName = S.wsName || 'Workspace';
  const activeWs = (S.wsList || []).find((w) => w.id === S.wsActive);
  const wsIni = wsName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'W';
  const collapsed = S.collapsed;
  const toggleMenu = (id) => () => shell.set({ menu: S.menu === id ? null : id });
  const v = {
    mnavOpen: S.mnav, closeMnav: () => shell.set({ mnav: false }), sideCls: S.mnav ? 'mo' : '',
    sideW: collapsed ? 68 : 240, sideZ: S.menu ? 60 : 30, collapsed, showLabels: !collapsed, brandJustify: collapsed ? 'center' : 'flex-start',
    toggleSide: () => shell.set({ collapsed: !collapsed, menu: null }),
    menuWs: toggleMenu('ws'), wsOpen: S.menu === 'ws',
    workspaces: (S.wsList?.length ? S.wsList : [{ id: 'x', name: wsName }]).map((w) => ({
      ini: w.name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || 'W',
      name: w.name, sub: w.leads != null ? `${w.leads} leads` : '', on: w.id === (S.wsActive || 'x'),
      pick: () => (w.id === S.wsActive ? shell.set({ menu: null }) : enter(w.id)),
    })),
    menuAcct: toggleMenu('acct'), acctOpen: S.menu === 'acct',
    acctItems: [
      ['Profile settings', '#b8aea8', () => navigate('/settings')],
      ['Billing and credits', '#b8aea8', () => navigate('/usage')],
      ['Sign out', '#f58a90', async () => { try { await api.post('/auth/logout'); } finally { window.location.assign('/'); } }],
    ].map(([label, col, act]) => ({ label, col, go: () => { shell.set({ menu: null }); act(); } })),
    groups: NAV.map((g) => {
      const open = !S.groupsClosed[g.id];
      return {
        label: g.label, labels: !collapsed, coll: collapsed, open, rot: open ? 0 : -90, show: open || collapsed,
        toggle: () => shell.set({ groupsClosed: { ...S.groupsClosed, [g.id]: open } }),
        items: g.items.map((it) => {
          const act = it[0] === active;
          return { label: it[1], icon: it[2], labels: !collapsed, just: collapsed ? 'center' : 'flex-start', active: act, cur: act ? 'page' : undefined, href: LINKS[it[0]], badge: it[4] || '', showBadge: !!it[4] && !collapsed, bd: act ? '#352a26' : 'transparent', bg: act ? '#1e1816' : 'transparent', col: act ? '#f7f3f0' : '#b8aea8', ico: act ? '#ff9a66' : '#9a8f88', fw: act ? 500 : 400, go: noop };
        }),
      };
    }),
  };
  return (
    <>
      {v.mnavOpen ? (
        <div
          className="mbd"
          onClick={v.closeMnav}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.62)", zIndex: "85" }}
        />
      ) : null}
      <aside
        className={`side ${v.sideCls}`}
        style={{ width: `${v.sideW}px`, flex: "0 0 auto", alignSelf: "flex-start", position: "sticky", top: "0", height: "100vh", background: "#0c0a09", borderRight: "1px solid #211b19", display: "flex", flexDirection: "column", transition: "width .22s cubic-bezier(.4,0,.2,1)", zIndex: v.sideZ }}
      >
        <div style={{ position: "absolute", inset: "0 0 auto 0", height: "220px", background: "radial-gradient(90% 100% at 0% 0%,rgba(255,138,76,.13),rgba(242,104,42,.05) 45%,transparent 72%)", pointerEvents: "none" }} />
        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: "10px", padding: "16px 14px 10px", minHeight: "62px", flexWrap: "wrap", justifyContent: v.brandJustify }}>
          <div style={{ width: "32px", height: "32px", borderRadius: "9px", background: "linear-gradient(145deg,#2a1b14,#171110)", border: "1px solid #352a26", display: "flex", alignItems: "center", justifyContent: "center", flex: "none", boxShadow: "0 0 18px rgba(242,104,42,.14)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 3.2 20.6 8 12 12.8 3.4 8z" fill="#ff7f45" />
              <path
                d="M3.4 12.2 12 17l8.6-4.8"
                stroke="#ff9a66"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity=".85"
              />
              <path
                d="M3.4 16.4 12 21.2l8.6-4.8"
                stroke="#ff8a4c"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity=".7"
              />
            </svg>
          </div>
          {v.showLabels ? (
            <>
              <span style={{ fontSize: "17px", fontWeight: "600", letterSpacing: "-.02em", flex: "1" }}>Scrapier</span>
              <button
                aria-label="Collapse sidebar"
                onClick={v.toggleSide}
                className="hv"
                style={{ width: "30px", height: "30px", borderRadius: "7px", border: "1px solid transparent", display: "flex", alignItems: "center", justifyContent: "center", color: "#9a8f88" }}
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
                  <use href="#i-panel-left" />
                </svg>
              </button>
            </>
          ) : null}
          {v.collapsed ? (
            <button
              aria-label="Expand sidebar"
              onClick={v.toggleSide}
              className="hv"
              style={{ width: "32px", height: "28px", borderRadius: "7px", border: "1px solid transparent", display: "flex", alignItems: "center", justifyContent: "center", color: "#9a8f88" }}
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
                <use href="#i-panel-left" />
              </svg>
            </button>
          ) : null}
        </div>
        <div style={{ position: "relative", padding: "0 12px 10px" }}>
          <button
            onClick={v.menuWs}
            aria-haspopup="menu"
            aria-label="Switch workspace"
            className="hv"
            style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "7px", borderRadius: "8px", background: "#141010", border: "1px solid #2d2421", justifyContent: v.brandJustify }}
          >
            <span style={{ width: "24px", height: "24px", borderRadius: "6px", background: "#1e1816", border: "1px solid #46372f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "600", color: "#ff9a66", flex: "none" }}>
              {wsIni}
            </span>
            {v.showLabels ? (
              <>
                <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: "13px", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {wsName}
                  </span>
                  <span style={{ fontSize: "11px", color: "#9a8f88" }}>{activeWs ? `${activeWs.leads} leads · ${activeWs.members} ${activeWs.members === 1 ? 'member' : 'members'}` : 'Workspace'}</span>
                </span>
                <span style={{ color: "#9a8f88" }}>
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
                    <use href="#i-chevrons-up-down" />
                  </svg>
                </span>
              </>
            ) : null}
          </button>
          {v.wsOpen ? (
            <div
              className="menu"
              role="menu"
              style={{ position: "absolute", left: "12px", top: "54px", width: "232px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 16px 40px rgba(0,0,0,.55)" }}
            >
              <div style={{ fontSize: "11px", color: "#9a8f88", padding: "6px 8px", letterSpacing: ".04em" }}>WORKSPACES</div>
              {(v.workspaces || []).map((w, i1) => (
                <button
                  key={i1}
                  role="menuitem"
                  onClick={w.pick}
                  className="mi"
                  style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "7px 8px", borderRadius: "7px", color: "#b8aea8", fontSize: "13px" }}
                >
                  <span style={{ width: "22px", height: "22px", borderRadius: "6px", background: "#1e1816", border: "1px solid #352a26", fontSize: "10px", fontWeight: "600", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {w.ini}
                  </span>
                  <span style={{ flex: "1", textAlign: "left", minWidth: 0 }}>
                    <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.name}</span>
                    {w.sub ? <span style={{ display: "block", fontSize: "11px", color: "#9a8f88" }}>{w.sub}</span> : null}
                  </span>
                  {w.on ? (
                    <span style={{ color: "#ff9a66" }}>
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
                        <use href="#i-check" />
                      </svg>
                    </span>
                  ) : null}
                </button>
              ))}
              {canCreate ? (
                <div style={{ borderTop: "1px solid #352a26", marginTop: "6px", paddingTop: "6px" }}>
                  {creating ? (
                    <form onSubmit={(e) => { e.preventDefault(); create(); }} style={{ display: "flex", flexDirection: "column", gap: "6px", padding: "2px 2px 4px" }}>
                      <input className="fld" autoFocus aria-label="New workspace name" placeholder="Workspace name" value={newName} onChange={(e) => setNewName(e.target.value)} />
                      {wsErr ? <span role="alert" style={{ color: "#f58a90", fontSize: "12px" }}>{wsErr}</span> : null}
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button type="submit" className="pri" disabled={newName.trim().length < 2} style={{ flex: 1 }}>Create</button>
                        <button type="button" className="hv" onClick={() => { setCreating(false); setNewName(''); setWsErr(''); }} style={{ padding: "0 10px", borderRadius: "8px", color: "#b8aea8" }}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <button role="menuitem" onClick={() => setCreating(true)} className="mi" style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "7px 8px", borderRadius: "7px", color: "#ff9a66", fontSize: "13px" }}>
                      <span style={{ width: "22px", textAlign: "center", fontSize: "16px", lineHeight: 1 }}>+</span> New workspace
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <nav
          aria-label="Primary"
          style={{ position: "relative", flex: "1", overflowY: "auto", overflowX: "hidden", padding: "4px 12px 8px", scrollbarWidth: "thin", scrollbarColor: "#2d2421 transparent" }}
        >
          {(v.groups || []).map((g, i1) => (
            <div key={i1} style={{ marginTop: "10px" }}>
              {g.labels ? (
                <button
                  onClick={g.toggle}
                  aria-expanded={g.open}
                  className="ln"
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 8px", fontSize: "11px", fontWeight: "500", letterSpacing: ".07em", color: "#9a8f88" }}
                >
                  <span>{g.label}</span>
                  <span style={{ transform: `rotate(${g.rot}deg)`, transition: "transform .18s", display: "flex" }}>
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
                </button>
              ) : null}
              {g.coll ? (
                <div style={{ height: "1px", background: "#211b19", margin: "6px 8px" }} />
              ) : null}
              {g.show ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
                  {(g.items || []).map((it, i2) => (
                    <a
                      key={i2}
                      href={it.href}
                      onClick={it.go}
                      title={it.label}
                      aria-current={it.cur}
                      className="nav"
                      style={{ position: "relative", display: "flex", alignItems: "center", gap: "11px", height: "36px", padding: "0 10px", borderRadius: "8px", fontSize: "14px", border: `1px solid ${it.bd}`, background: it.bg, color: it.col, justifyContent: it.just, transition: "background .15s,color .15s" }}
                    >
                      {it.active ? (
                        <span style={{ position: "absolute", inset: "0", borderRadius: "8px", background: "radial-gradient(80% 140% at 0% 50%,rgba(242,104,42,.16),transparent 70%)", pointerEvents: "none" }} />
                      ) : null}
                      <svg
                        className="i"
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={it.ico}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        style={{ position: "relative" }}
                      >
                        <use href={`#i-${it.icon}`} />
                      </svg>
                      {it.labels ? (
                        <span style={{ position: "relative", flex: "1", whiteSpace: "nowrap", fontWeight: it.fw }}>{it.label}</span>
                      ) : null}
                      {it.showBadge ? (
                        <span
                          className="mono"
                          style={{ position: "relative", fontSize: "11px", color: "#b8aea8", background: "#1e1816", border: "1px solid #352a26", borderRadius: "5px", padding: "0 6px", lineHeight: "18px" }}
                        >
                          {it.badge}
                        </span>
                      ) : null}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </nav>
        <div style={{ position: "relative", padding: "10px 12px 12px", borderTop: "1px solid #211b19", display: "flex", flexDirection: "column", gap: "10px" }}>
          <SidebarCredits showLabels={v.showLabels} collapsed={v.collapsed} />
          <div style={{ position: "relative" }}>
            <button
              onClick={v.menuAcct}
              aria-haspopup="menu"
              aria-label="Account menu"
              className="hv"
              style={{ width: "100%", display: "flex", alignItems: "center", gap: "10px", padding: "7px", borderRadius: "9px", border: "1px solid transparent", justifyContent: v.brandJustify }}
            >
              <span style={{ width: "30px", height: "30px", borderRadius: "50%", background: "linear-gradient(145deg,#3a2418,#231812)", border: "1px solid #46372f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px", fontWeight: "600", color: "#ffe0cf", flex: "none" }}>
                {getUser() ? initials(getUser().name) : ''}
              </span>
              {v.showLabels ? (
                <>
                  <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: "13px", fontWeight: "500" }}>{getUser() ? getUser().name : ""}</span>
                    <span style={{ fontSize: "11px", color: "#9a8f88" }}>{getUser() ? roleLabel(getUser().role) : ""}</span>
                  </span>
                  <span style={{ color: "#9a8f88" }}>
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
                      <use href="#i-chevrons-up-down" />
                    </svg>
                  </span>
                </>
              ) : null}
            </button>
            {v.acctOpen ? (
              <div
                className="menu"
                role="menu"
                style={{ position: "absolute", left: "0", bottom: "52px", width: "216px", background: "#1a1514", border: "1px solid #352a26", borderRadius: "10px", padding: "6px", zIndex: "60", boxShadow: "0 -12px 40px rgba(0,0,0,.55)" }}
              >
                {(v.acctItems || []).map((a, i1) => (
                  <button
                    key={i1}
                    role="menuitem"
                    onClick={a.go}
                    className="mi"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "7px", fontSize: "13px", color: a.col }}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </aside>
      {S.menu ? <div onClick={() => shell.set({ menu: null })} style={{ position: 'fixed', inset: '0', zIndex: '50' }} /> : null}
    </>
  );
}
