import { prisma } from '../db.js';
import { parse, z } from '../lib/http.js';

import { getSettings } from '../lib/settings.js';
const WINDOW = 3000; // most recent rows considered per request

// Turns a raw ActivityLog row into what the screen shows. result: ok | warn | fail.
function describe(a, names) {
  const m = a.meta || {};
  const [group, ...rest] = a.action.split('.');
  const verb = rest.join('.');
  const credits = (n) => (n != null ? ` · ${n} credits` : '');
  const r = (type, text, detail = '', result = 'ok') => ({ type, text, detail, result });
  switch (group) {
    case 'auth': return r('Auth', 'Signed in');
    case 'search': {
      if (verb === 'created') return r('Search', 'Started a lead search', `Budget ${m.budget ?? '—'} credits · estimate ${m.estimate ?? '—'}`);
      if (verb === 'failed') return r('Search', 'A lead search failed', m.note || '', 'fail');
      return r('Search', `Lead search ${verb}, ${m.found ?? 0} businesses saved`, m.note || '', verb === 'cancelled' ? 'warn' : 'ok');
    }
    case 'lead': {
      const ch = [m.status && `status → ${m.status.toLowerCase()}`, 'assignedToId' in m && (m.assignedToId ? 'assigned' : 'unassigned'), m.email && 'email edited'].filter(Boolean).join(', ');
      return r('Lead', `Updated ${names.lead[a.target] || 'a lead'}`, ch);
    }
    case 'audit': return r('Audit', `Audited ${m.domain || 'a website'}`, `Health score ${m.health ?? '—'}`);
    case 'task': {
      const n = m.name || 'a task';
      if (verb === 'created') return r('Task', `Created task “${n}”`);
      if (verb === 'deleted') return r('Task', `Deleted task “${n}”`);
      if (verb === 'paused') return r('Task', `Paused task “${n}”`);
      if (verb === 'resumed') return r('Task', `Resumed task “${n}”`);
      if (verb === 'started') return r('Task', `Started task “${n}” manually`);
      return r('Task', `Task “${n}” ${verb === 'done' ? 'finished' : 'failed'}`, `${m.spent ?? 0} credits used`, verb === 'done' ? 'ok' : 'fail');
    }
    case 'engine': {
      const [engine, status] = rest;
      const label = { ads: 'Advertising', seo: 'SEO & GEO', jobs: 'Job', sales: 'Sales' }[engine] || engine;
      return r('Engine', `${label} lookup ${status === 'done' ? 'finished' : status}`, `${m.spent ?? 0} credits used${m.note ? ' · ' + m.note : ''}`, status === 'done' ? 'ok' : status === 'cancelled' ? 'warn' : 'fail');
    }
    case 'collection': {
      const n = m.name || 'a collection';
      if (verb === 'created') return r('Collection', `Created collection “${n}”`);
      if (verb === 'deleted') return r('Collection', `Deleted collection “${n}”`);
      return r('Collection', `Added ${m.count ?? ''} lead${m.count === 1 ? '' : 's'} to “${n}”`);
    }
    case 'user': return verb === 'password' ? r('Auth', 'Changed their password') : r('Team', verb === 'created' ? 'Added a team member' : `Updated ${m.name || 'a team member'}`, verb === 'created' ? '' : [m.role && `role → ${m.role.toLowerCase()}`, 'active' in m && (m.active ? 'reactivated' : 'deactivated')].filter(Boolean).join(', '));
    case 'settings': return r('Settings', verb === 'rescored' ? `Re-scored all leads, ${m.changed ?? 0} changed` : 'Changed workspace settings', (m.sections || []).join(', '));
    case 'workspace': return r('Team', verb === 'created' ? `Created workspace ${m.name || ''}`.trim() : verb === 'renamed' ? `Renamed workspace to ${m.name || ''}`.trim() : `Added ${m.name || 'someone'} to a workspace`);
    case 'import': return r('Lead', `Imported ${m.imported ?? 0} leads from ${m.file || 'a CSV file'}`, [m.duplicates ? `${m.duplicates} already here` : '', m.collection ? `added to ${m.collection}` : ''].filter(Boolean).join(' · '));
    case 'export': return r('Lead', `Exported ${m.count ?? 0} leads to CSV`);
    case 'limit': return r('Settings', 'Changed a credit limit', `${a.target} · ${m.dailyCredits ?? '—'} credits a day`);
    default: return r('Other', a.action);
  }
}

export default async function activityRoutes(app) {
  app.get('/api/activity', { preHandler: app.auth }, async (req) => {
    const q = parse(z.object({ type: z.string().optional(), actor: z.string().optional(), q: z.string().max(100).optional(), limit: z.coerce.number().int().min(1).max(2000).default(20) }), req.query);
    const retentionDays = getSettings().retentionDays;
    const since = retentionDays ? new Date(Date.now() - retentionDays * 864e5) : new Date(0);
    const seeAll = ['ADMIN', 'MANAGER'].includes(req.user.role);
    const rows = await prisma.activityLog.findMany({
      where: { createdAt: { gte: since }, ...(seeAll ? {} : { userId: req.user.sub }) },
      orderBy: { createdAt: 'desc' }, take: WINDOW, include: { user: { select: { name: true } } },
    });
    const leadIds = [...new Set(rows.filter((x) => x.action === 'lead.updated').map((x) => x.target))];
    const leads = leadIds.length ? await prisma.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, name: true } }) : [];
    const names = { lead: Object.fromEntries(leads.map((l) => [l.id, l.name])) };
    let events = rows.map((a) => ({ id: a.id, at: a.createdAt, actor: a.user?.name || 'System', ...describe(a, names) }));
    const actors = [...new Set(events.map((e) => e.actor))].sort();
    const needle = (q.q || '').trim().toLowerCase();
    events = events.filter((e) => (!q.type || q.type === 'All' || e.type === q.type) && (!q.actor || q.actor === 'All actors' || e.actor === q.actor) && (!needle || `${e.text} ${e.actor} ${e.detail}`.toLowerCase().includes(needle)));
    return { events: events.slice(0, q.limit), total: events.length, actors, retentionDays };
  });
}
