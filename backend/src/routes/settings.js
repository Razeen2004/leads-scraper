import bcrypt from 'bcryptjs';
import { prisma, rawPrisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { getSettings, saveSettings } from '../lib/settings.js';
import { scoreLead } from '../lib/leads.js';

const patchSchema = z.object({
  general: z.object({ name: z.string().trim().min(1).max(80), country: z.string().max(60), timezone: z.string().max(60), currency: z.string().max(20), dateFormat: z.string().max(20) }).partial(),
  scoring: z.object({ website: z.number().int().min(0).max(100), demand: z.number().int().min(0).max(100), contact: z.number().int().min(0).max(100), threshold: z.number().int().min(50).max(95) }).partial(),
  notify: z.object({ searchDone: z.boolean(), taskFailed: z.boolean(), creditAlert: z.boolean(), providerSlow: z.boolean(), memberJoined: z.boolean() }).partial(),
  retentionDays: z.number().int().min(30).max(3650).nullable(),
}).partial();

export default async function settingsRoutes(app) {
  // The workspace name belongs to the active workspace; scoring rules, alerts and retention are shared by all of them.
  const withName = async (settings, ws) => ({ ...settings, general: { ...settings.general, name: (await rawPrisma.workspace.findUnique({ where: { id: ws }, select: { name: true } }))?.name || settings.general.name } });

  app.get('/api/settings', { preHandler: app.auth }, async (req) => ({ settings: await withName(getSettings(), req.user.ws) }));

  app.put('/api/settings', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const patch = parse(patchSchema, req.body);
    const next = { ...getSettings().scoring, ...(patch.scoring || {}) };
    if (patch.scoring && next.website + next.demand + next.contact !== 100) return reply.code(400).send({ error: 'Scoring weights must total 100' });
    if (patch.general?.name) {
      const dup = await rawPrisma.workspace.findFirst({ where: { id: { not: req.user.ws }, name: { equals: patch.general.name, mode: 'insensitive' } } });
      if (dup) return reply.code(409).send({ error: 'A workspace with this name already exists' });
      await rawPrisma.workspace.update({ where: { id: req.user.ws }, data: { name: patch.general.name } });
    }
    const settings = await withName(await saveSettings(patch), req.user.ws);
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'settings.updated', meta: { sections: Object.keys(patch) } } });
    return { settings };
  });

  // Applies the current weights to every saved lead (no Scrapier calls, no credits).
  app.post('/api/settings/rescore', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req) => {
    let n = 0, cursor;
    for (;;) {
      const batch = await prisma.lead.findMany({ take: 200, orderBy: { id: 'asc' }, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      if (!batch.length) break;
      for (const l of batch) { const { score, signals } = scoreLead(l, l.audit); if (score !== l.score) { await prisma.lead.update({ where: { id: l.id }, data: { score, signals } }); n++; } }
      cursor = batch[batch.length - 1].id;
    }
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'settings.rescored', meta: { changed: n } } });
    return { changed: n };
  });

  app.post('/api/auth/password', { preHandler: app.auth }, async (req, reply) => {
    const b = parse(z.object({ current: z.string().min(1), next: z.string().min(10).max(100) }), req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!(await bcrypt.compare(b.current, user.passwordHash))) return reply.code(400).send({ error: 'Your current password is wrong' });
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(b.next, 12) } });
    await prisma.activityLog.create({ data: { userId: user.id, action: 'user.password' } });
    return { ok: true };
  });

  app.get('/api/export/leads', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    const leads = await prisma.lead.findMany({ orderBy: { score: 'desc' }, include: { search: { select: { query: true, location: true } } } });
    const esc = (c) => `"${String(c ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [['Name', 'Website', 'Phone', 'Email', 'Address', 'Category', 'Rating', 'Reviews', 'Score', 'Status', 'Search', 'Location']]
      .concat(leads.map((l) => [l.name, l.website, l.phone, l.email, l.address, l.category, l.rating, l.reviews, l.score, l.status, l.search?.query, l.search?.location]));
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'export.leads', meta: { count: leads.length } } });
    return reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="leads.csv"').send(rows.map((r) => r.map(esc).join(',')).join('\n'));
  });
}
