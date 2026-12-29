import { prisma } from '../db.js';

// Workspace settings. Defaults apply until an admin saves; `current` is read synchronously by the scorer.
export const DEFAULTS = {
  general: { name: 'Northwind Digital', country: 'United States', timezone: 'Asia/Karachi (UTC+5)', currency: 'USD ($)', dateFormat: '21 Dec 2026' },
  // Weights are points out of 100. The advertising signal is not part of a lead's score yet, so it is not offered.
  scoring: { website: 50, demand: 25, contact: 25, threshold: 70 },
  notify: { searchDone: true, taskFailed: true, creditAlert: true, providerSlow: false, memberJoined: false },
  disabledEndpoints: [], // Scrapier endpoint keys (see scrapier/endpoints.js) an admin has switched off
  retentionDays: 90, // how far back Activity Logs shows; null = everything
};

let current = structuredClone(DEFAULTS);
export const getSettings = () => current;

export async function loadSettings() {
  const row = await prisma.setting.findUnique({ where: { key: 'workspace' } });
  current = merge(DEFAULTS, row?.value || {});
  return current;
}

export async function saveSettings(patch) {
  current = merge(current, patch);
  await prisma.setting.upsert({ where: { key: 'workspace' }, create: { key: 'workspace', value: current }, update: { value: current } });
  return current;
}

function merge(base, patch) {
  const out = structuredClone(base);
  for (const k of Object.keys(patch)) {
    out[k] = patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k]) && out[k] && typeof out[k] === 'object' ? { ...out[k], ...patch[k] } : patch[k];
  }
  return out;
}
