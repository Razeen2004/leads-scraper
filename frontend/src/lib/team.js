import { api } from './api.js';

// Active team members for the "Assign to" menus. Loaded once, on first use.
const T = { users: [], state: 'idle' };

export function teamOptions(self) {
  if (T.state === 'idle') {
    T.state = 'loading';
    api.get('/users').then((r) => { T.users = r.users.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name })); T.state = 'done'; self.setState({}); }).catch(() => { T.state = 'idle'; });
  }
  return [{ id: null, name: 'Unassigned' }, ...T.users];
}

// Saves the assignment, then tells the screen what to show.
export async function assignLead(leadId, member) {
  await api.patch(`/leads/${leadId}`, { assignedToId: member.id });
  return member.id ? `Assigned to ${member.name}` : 'Lead unassigned';
}
