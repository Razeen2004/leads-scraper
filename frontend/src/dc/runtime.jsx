// Runtime for the pages converted from the design export.
//
// The design describes each screen as a small stateful class (state + a flat set of values and handlers
// returned by renderVals()) bound to a template. The pages keep that structure, so DCLogic is a minimal
// stand-in for the design's base class: setState merges synchronously and asks React to re-render.
import { useEffect, useReducer, useState } from 'react';
import Layout from '../shell/Layout.jsx';
import { useShell } from '../shell/store.js';

export const noop = () => {};

// The design sometimes binds a whole inline style as a "a:b;c:d" string; React needs an object.
export function cssObj(v) {
  if (!v) return undefined;
  if (typeof v === 'object') return v;
  const out = {};
  for (const decl of String(v).split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim();
    if (!prop) continue;
    const key = prop.startsWith('--') ? prop : prop.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^webkit/, 'Webkit');
    out[key] = decl.slice(i + 1).trim();
  }
  return out;
}

// Each screen is its own component instance, so shell state that should survive a page change (whether the
// sidebar is collapsed, which menu groups are closed) is kept here and copied into every new page instance.
const SHELL_KEYS = ['collapsed', 'groupsClosed'];
const shellMemory = {};

export class DCLogic {
  constructor(props) {
    this.props = props || {};
    this.state = {};
    this._notify = null;
  }

  get state() { return this._state; }

  // Subclasses assign this.state in their constructor; fold the remembered shell state into it.
  set state(v) {
    const next = { ...v };
    for (const k of SHELL_KEYS) if (k in next && k in shellMemory) next[k] = shellMemory[k];
    this._state = next;
  }

  setState(update) {
    const patch = typeof update === 'function' ? update(this.state) : update;
    if (!patch) return;
    for (const k of SHELL_KEYS) if (k in patch) shellMemory[k] = patch[k];
    this._state = { ...this._state, ...patch };
    if (this._notify) this._notify();
  }
}

function usePageInstance(Component) {
  const [, force] = useReducer((n) => n + 1, 0);
  const [inst] = useState(() => new Component({}));
  useEffect(() => {
    inst._notify = force;
    return () => {
      inst._notify = null;
      clearTimeout(inst._tt);
    };
  }, [inst]);
  return inst;
}

// Page that uses the shared shell (sidebar, header, menus, toast).
export function createPage(Component, renderMain, renderOverlays) {
  return function Page() {
    const inst = usePageInstance(Component);
    useShell(); // re-render when shell data (the notification bell) changes
    const v = inst.renderVals();
    return <Layout v={v} main={renderMain(v)} overlays={renderOverlays(v)} />;
  };
}

// Page that renders its own full frame (the dashboard).
export function createFullPage(Component, renderFull) {
  return function Page() {
    const inst = usePageInstance(Component);
    useShell();
    return renderFull(inst.renderVals());
  };
}
