import { api } from '../lib/api.js';
import { shell } from './store.js';

export const ago = (t) => {
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  if (m < 2) return 'Just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  return d + (d === 1 ? ' day ago' : ' days ago');
};

export async function loadNotifs() {
  try { const r = await api.get('/notifications'); shell.set({ notifs: r.items, unread: r.unread }); } catch { /* the bell just keeps its last state */ }
}

export async function markAllRead() {
  try { await api.post('/notifications/read-all'); } finally { await loadNotifs(); }
}

// Values the header bell menu binds to (used by every screen's header).
export function bellVals() {
  const { notifs = [], unread = 0 } = shell.get();
  return {
    notifs: notifs.slice(0, 6).map((n) => ({ t: n.title + ' · ' + n.body, when: ago(n.createdAt), dot: n.read ? '#46372f' : '#ff7f45' })),
    hasUnread: unread > 0,
    markRead: markAllRead,
  };
}
