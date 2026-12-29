import { api } from './api.js';
import { ago } from '../shell/notifs.js';

// Notes on a lead, loaded when its drawer opens and kept for the session.
const N = {};

export function notesOf(self, leadId) {
  if (!leadId) return [];
  if (!N[leadId]) {
    N[leadId] = { list: [], loading: true };
    api.get(`/leads/${leadId}`).then((r) => { N[leadId] = { list: r.lead.notes || [], loading: false }; self.setState({}); }).catch(() => { delete N[leadId]; });
  }
  return N[leadId].list.map((n) => ({ body: n.body, by: n.user?.name || 'You', when: ago(n.createdAt) }));
}

export async function addNote(leadId, body) {
  const text = (body || '').trim();
  if (!text) throw new Error('Write a note first');
  const { note } = await api.post(`/leads/${leadId}/notes`, { body: text });
  const cur = N[leadId] || { list: [], loading: false };
  N[leadId] = { ...cur, list: [{ ...note, user: { name: 'You' } }, ...cur.list] };
}
