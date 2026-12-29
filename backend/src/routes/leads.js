import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { scrapierCall } from '../scrapier/client.js';
import { summariseAudit, scoreLead, domainOf } from '../lib/leads.js';
import { getSettings } from '../lib/settings.js';

const listSchema = z.object({
  q: z.string().optional(),
  status: z.enum(['NEW', 'QUALIFIED', 'CONTACTED', 'WON', 'LOST']).optional(),
  searchId: z.string().optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  noWebsite: z.enum(['true', 'false']).optional(),
  tag: z.string().max(40).optional(),
  sort: z.enum(['score', 'recent', 'name']).default('score'),
  dir: z.enum(['asc', 'desc']).optional(),
  // The Lead Generation tabs: high = at or above the Settings threshold, poor = audited with health under 50.
  view: z.enum(['all', 'high', 'poor']).default('all'),
  counts: z.enum(['0', '1']).default('0'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});


// One definition of "which leads" for the list, its tab counts and the CSV export, so they always agree.
function leadFilter(f) {
  const where = {};
  if (f.status) where.status = f.status;
  if (f.searchId) where.searchId = f.searchId;
  if (f.minScore != null) where.score = { gte: f.minScore };
  if (f.noWebsite === 'true') where.domain = '';
  if (f.tag) where.tags = { has: f.tag };
  if (f.q) where.OR = [{ name: { contains: f.q, mode: 'insensitive' } }, { domain: { contains: f.q, mode: 'insensitive' } }, { address: { contains: f.q, mode: 'insensitive' } }, { category: { contains: f.q, mode: 'insensitive' } }];
  const high = { score: { gte: getSettings().scoring.threshold } };
  const poor = { audit: { path: ['health'], lt: 50 } };
  return { where, high, poor, view: f.view === 'high' ? high : f.view === 'poor' ? poor : {} };
}

export default async function leadRoutes(app) {
  // Every tag in this workspace with how many leads carry it, for the pickers in Tasks and Lead Generation.
  app.get('/api/tags', { preHandler: app.auth }, async () => {
    const rows = await prisma.lead.findMany({ where: { tags: { isEmpty: false } }, select: { tags: true } });
    const n = new Map();
    for (const r of rows) for (const t of r.tags) n.set(t, (n.get(t) || 0) + 1);
    return { tags: [...n].map(([tag, leads]) => ({ tag, leads })).sort((a, b) => b.leads - a.leads || a.tag.localeCompare(b.tag)) };
  });

  app.get('/api/leads', { preHandler: app.auth }, async (req) => {
    const f = parse(listSchema, req.query);
    const { where, view, high, poor } = leadFilter(f);
    // The id is the last sort key so a page boundary never repeats or skips a lead when scores tie.
    const dir = f.dir || (f.sort === 'name' ? 'asc' : 'desc');
    const orderBy = f.sort === 'score' ? [{ score: dir }, { createdAt: 'desc' }, { id: 'asc' }] : f.sort === 'name' ? [{ name: dir }, { id: 'asc' }] : [{ createdAt: dir }, { id: 'asc' }];
    const [total, leads, counts] = await Promise.all([
      prisma.lead.count({ where: { AND: [where, view] } }),
      prisma.lead.findMany({ where: { AND: [where, view] }, orderBy, skip: (f.page - 1) * f.pageSize, take: f.pageSize, include: { assignedTo: { select: { id: true, name: true } }, search: { select: { location: true } } } }),
      f.counts === '1' ? Promise.all([prisma.lead.count({ where }), prisma.lead.count({ where: { AND: [where, high] } }), prisma.lead.count({ where: { AND: [where, poor] } })]).then(([all, h, p]) => ({ all, high: h, poor: p })) : null,
    ]);
    return { total, page: f.page, pageSize: f.pageSize, leads, ...(counts ? { counts } : {}) };
  });

  app.get('/api/leads/:id', { preHandler: app.auth }, async (req, reply) => {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: { assignedTo: { select: { id: true, name: true } }, notes: { orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true } } } } },
    });
    if (!lead) return reply.code(404).send({ error: 'Not found' });
    return { lead };
  });

  app.patch('/api/leads/:id', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req) => {
    const b = parse(z.object({ status: z.enum(['NEW', 'QUALIFIED', 'CONTACTED', 'WON', 'LOST']).optional(), assignedToId: z.string().nullable().optional(), email: z.string().email().or(z.literal('')).optional() }), req.body);
    const data = { ...b };
    if (b.status === 'CONTACTED' || b.status === 'WON') { const cur = await prisma.lead.findUnique({ where: { id: req.params.id }, select: { contactedAt: true } }); if (cur && !cur.contactedAt) data.contactedAt = new Date(); }
    if (b.status === 'WON') data.wonAt = new Date();
    else if (b.status) data.wonAt = null;
    const lead = await prisma.lead.update({ where: { id: req.params.id }, data });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'lead.updated', target: lead.id, meta: b } });
    return { lead };
  });

  app.post('/api/leads/:id/notes', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    const { body } = parse(z.object({ body: z.string().trim().min(1).max(4000) }), req.body);
    const note = await prisma.note.create({ data: { leadId: req.params.id, userId: req.user.sub, body } });
    return reply.code(201).send({ note });
  });

  // Saves a business found elsewhere (an advertiser, an audited website) as a lead. Never spends credits.
  // It lands under a per-user "From <source>" search so it shows up in Lead Generation like any other lead.
  app.post('/api/leads/from-company', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req) => {
    const b = parse(z.object({ source: z.enum(['advertisers', 'audits']), company: z.string().trim().min(1).max(200), website: z.string().max(300).optional() }), req.body);
    const website = b.website ? (b.website.includes('//') ? b.website : `https://${b.website}`) : '';
    const domain = domainOf(website);
    const name = `From ${b.source}`;
    let search = await prisma.search.findFirst({ where: { userId: req.user.sub, name } });
    if (!search) search = await prisma.search.create({ data: { userId: req.user.sub, name, query: b.source, location: '', maxResults: 0, budget: 0, status: 'DONE' } });
    const placeId = `${b.source}:${(domain || b.company).toLowerCase()}`;
    const exists = await prisma.lead.findUnique({ where: { searchId_placeId: { searchId: search.id, placeId } } });
    if (exists) return { lead: exists, added: false };
    // An audit we already have for this site feeds the score, the same way a lead audited later would.
    const a = domain ? await prisma.audit.findFirst({ where: { domain }, orderBy: { createdAt: 'desc' } }) : null;
    const audit = a ? { health: a.health, seo: a.seo, tech: a.tech, failed: a.issues.filter((i) => i.severity !== 'Improvement').map((i) => i.title), issues: a.issues.filter((i) => i.severity === 'Improvement').map((i) => i.title), url: a.url, at: a.createdAt.toISOString() } : null;
    const draft = { name: b.company, website, domain };
    const { score, signals } = scoreLead(draft, audit);
    const lead = await prisma.lead.create({ data: { searchId: search.id, placeId, name: b.company, website, domain, score, signals, ...(audit ? { audit } : {}) } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'lead.updated', target: lead.id, meta: { source: b.source } } });
    return { lead, added: true };
  });

  // Run the website audit for one lead (10 credits, or free if cached). Goes through the budget guard.
  app.post('/api/leads/:id/audit', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    const lead = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!lead) return reply.code(404).send({ error: 'Not found' });
    if (!lead.website) return reply.code(400).send({ error: 'This lead has no website to audit' });
    const data = await scrapierCall('seo', lead.website, { userId: req.user.sub });
    const audit = summariseAudit(data);
    if (!audit) return reply.code(502).send({ error: 'The audit failed (no charge). Try again later.' });
    const { score, signals } = scoreLead(lead, audit);
    const updated = await prisma.lead.update({ where: { id: lead.id }, data: { audit, score, signals } });
    return { lead: updated };
  });

  // CSV of the same leads the list shows for these filters, or of specific leads (ids=a,b,c), best score first.
  app.get('/api/leads/export.csv', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    const f = parse(listSchema.partial().extend({ ids: z.string().max(60000).optional() }), req.query);
    const { where, view } = leadFilter({ view: 'all', ...f });
    const ids = (f.ids || '').split(',').filter(Boolean).slice(0, 2000);
    const rows = await prisma.lead.findMany({ where: { AND: [where, view, ...(f.ids ? [{ id: { in: ids } }] : [])] }, orderBy: [{ score: 'desc' }, { id: 'asc' }], take: 50000, include: { search: { select: { location: true } } } });
    const esc = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const head = [['Business', 'name'], ['Website', 'website'], ['Phone', 'phone'], ['Email', 'email'], ['Address', 'address'], ['Category', 'category'], ['Rating', 'rating'], ['Reviews', 'reviews'], ['Score', 'score'], ['Status', 'status']];
    const csv = [head.map((h) => h[0]).join(','), ...rows.map((r) => head.map((h) => esc(r[h[1]])).join(','))].join('\r\n');
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'export.leads', meta: { count: rows.length } } });
    return reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="leads.csv"').send('\uFEFF' + csv);
  });
}
