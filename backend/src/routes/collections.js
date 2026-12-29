import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';

export default async function collectionRoutes(app) {
  const canEdit = requireRole('ADMIN', 'MANAGER', 'ANALYST');

  app.get('/api/collections', { preHandler: app.auth }, async () => {
    const list = await prisma.collection.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { leads: true } }, user: { select: { name: true } }, leads: { orderBy: { addedAt: 'desc' }, take: 1, select: { addedAt: true } } },
    });
    return { collections: list.map(({ leads, ...c }) => ({ ...c, updatedAt: leads[0]?.addedAt || c.createdAt })) };
  });

  app.post('/api/collections', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const b = parse(z.object({ name: z.string().trim().min(1).max(100), description: z.string().trim().max(300).default('') }), req.body);
    const collection = await prisma.collection.create({ data: { ...b, userId: req.user.sub } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'collection.created', target: collection.id, meta: { name: b.name } } });
    return reply.code(201).send({ collection });
  });

  app.delete('/api/collections/:id', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const cur = await prisma.collection.findUnique({ where: { id: req.params.id } });
    if (!cur) return reply.code(404).send({ error: 'Not found' });
    await prisma.collection.delete({ where: { id: cur.id } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'collection.deleted', target: cur.id, meta: { name: cur.name } } });
    return { ok: true };
  });

  app.post('/api/collections/:id/leads', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const { leadIds } = parse(z.object({ leadIds: z.array(z.string()).min(1).max(500) }), req.body);
    const col = await prisma.collection.findUnique({ where: { id: req.params.id } });
    if (!col) return reply.code(404).send({ error: 'Not found' });
    const found = await prisma.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true } });
    const r = await prisma.collectionLead.createMany({ data: found.map((l) => ({ collectionId: req.params.id, leadId: l.id })), skipDuplicates: true });
    if (r.count) await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'collection.added', target: col.id, meta: { name: col.name, count: r.count } } });
    return { added: r.count };
  });

  app.delete('/api/collections/:id/leads/:leadId', { preHandler: [app.auth, canEdit] }, async (req) => {
    const r = await prisma.collectionLead.deleteMany({ where: { collectionId: req.params.id, leadId: req.params.leadId } });
    return { removed: r.count };
  });

  // Works the whole list at once: assign everyone to a team member and/or set one status. Costs nothing.
  app.post('/api/collections/:id/bulk', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const b = parse(z.object({ assignedToId: z.string().nullable().optional(), status: z.enum(['NEW', 'QUALIFIED', 'CONTACTED', 'WON', 'LOST']).optional() }), req.body);
    if (b.assignedToId === undefined && !b.status) return reply.code(400).send({ error: 'Pick a person or a status to apply' });
    const col = await prisma.collection.findUnique({ where: { id: req.params.id } });
    if (!col) return reply.code(404).send({ error: 'Not found' });
    if (b.assignedToId) {
      const u = await prisma.user.findUnique({ where: { id: b.assignedToId } });
      if (!u || !u.active) return reply.code(400).send({ error: 'That team member is not active' });
    }
    const ids = (await prisma.collectionLead.findMany({ where: { collectionId: col.id }, select: { leadId: true } })).map((x) => x.leadId);
    const data = {};
    if (b.assignedToId !== undefined) data.assignedToId = b.assignedToId;
    if (b.status) data.status = b.status;
    const r = await prisma.lead.updateMany({ where: { id: { in: ids } }, data });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'lead.updated', target: col.id, meta: { collection: col.name, count: r.count, ...(b.status ? { status: b.status } : {}) } } });
    return { updated: r.count };
  });

  // Best leads first, one page at a time (a collection can hold tens of thousands). `unaudited=1` lists only leads that
  // have a website and no audit yet, which is what "Audit N websites" works through.
  app.get('/api/collections/:id/leads', { preHandler: app.auth }, async (req, reply) => {
    const q = parse(z.object({ limit: z.coerce.number().int().min(1).max(500).default(100), offset: z.coerce.number().int().min(0).default(0), unaudited: z.enum(['0', '1']).default('0') }), req.query);
    const col = await prisma.collection.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!col) return reply.code(404).send({ error: 'Not found' });
    const todo = { website: { not: '' }, audit: { equals: Prisma.DbNull } };
    const where = { collectionId: col.id, ...(q.unaudited === '1' ? { lead: todo } : {}) };
    const [rows, total, unaudited] = await Promise.all([
      prisma.collectionLead.findMany({ where, include: { lead: { include: { search: { select: { location: true } }, assignedTo: { select: { name: true } } } } }, orderBy: [{ lead: { score: 'desc' } }, { leadId: 'asc' }], take: q.limit, skip: q.offset }),
      prisma.collectionLead.count({ where }),
      prisma.collectionLead.count({ where: { collectionId: col.id, lead: todo } }),
    ]);
    return { leads: rows.map((x) => x.lead), total, unaudited };
  });

  // The whole collection as a CSV (the screen only loads a page at a time).
  app.get('/api/collections/:id/export.csv', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const col = await prisma.collection.findUnique({ where: { id: req.params.id } });
    if (!col) return reply.code(404).send({ error: 'Not found' });
    const rows = await prisma.collectionLead.findMany({ where: { collectionId: col.id }, include: { lead: true }, orderBy: [{ lead: { score: 'desc' } }, { leadId: 'asc' }] });
    const esc = (c) => `"${String(c ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
    const head = ['Business', 'Website', 'Phone', 'Email', 'Address', 'Category', 'Rating', 'Reviews', 'Score', 'Status'];
    const csv = [head, ...rows.map(({ lead: l }) => [l.name, l.website, l.phone, l.email, l.address, l.category, l.rating ?? '', l.reviews ?? '', l.score, l.status])].map((r) => r.map(esc).join(',')).join('\r\n');
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'export.collection', target: col.id, meta: { count: rows.length } } });
    return reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', `attachment; filename="${col.name.replace(/[^\w-]+/g, '-') || 'collection'}.csv"`).send('\uFEFF' + csv);
  });
}
