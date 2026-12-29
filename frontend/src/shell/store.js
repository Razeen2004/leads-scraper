import { useSyncExternalStore } from 'react';

// State that belongs to the app shell (sidebar, its menus, its toast), not to any one screen.
// The shell is mounted once, so this survives page changes; collapsed/closed groups also survive reloads.
const KEY = 'scrapier.shell';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* ignore a corrupt value */ }

let state = { collapsed: !!saved.collapsed, groupsClosed: saved.groupsClosed || {}, mnav: false, menu: null, toast: null, notifs: [], unread: 0 };
const listeners = new Set();
let toastTimer;

export const shell = {
  // In-app navigation. AppShell swaps in the router's navigate; until then (or outside the app) it is a full page load.
  go: (path) => window.location.assign(path),
  // Screens register a function here (keyed by their path) that reloads their data quietly; AppShell calls the current screen's when the workspace changes.
  live: {},
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    if ('collapsed' in patch || 'groupsClosed' in patch) {
      try { localStorage.setItem(KEY, JSON.stringify({ collapsed: state.collapsed, groupsClosed: state.groupsClosed })); } catch { /* storage full or blocked */ }
    }
    listeners.forEach((l) => l());
  },
  toast(msg) {
    clearTimeout(toastTimer);
    shell.set({ toast: msg });
    toastTimer = setTimeout(() => shell.set({ toast: null }), 2400);
  },
};

export const useShell = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
