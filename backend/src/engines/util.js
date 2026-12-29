// Small helpers shared by the engines.
export const unwrap = (r) => (r && r.data && typeof r.data === 'object' ? r.data : r || {});
export const arr = (v) => (Array.isArray(v) ? v : []);
export const num = (v) => { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) && v !== null && v !== '' ? n : null; };
export const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));

export function hostOf(v) {
  if (!v) return '';
  try { return new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return String(v).toLowerCase(); }
}
export const sameSite = (a, b) => { const x = hostOf(a); const y = hostOf(b); return !!x && !!y && (x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`)); };

export function daysSince(date) {
  const t = Date.parse(date);
  return Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 86400000)) : null;
}
