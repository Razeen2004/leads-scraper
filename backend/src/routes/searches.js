import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { runSearch, cancelSearch, estimateCredits } from '../lib/searchRunner.js';
import { spentToday } from '../scrapier/budget.js';
import { cleanTag } from '../lib/tags.js';

const createSchema = z.object({
  name: z.string().trim().max(120).optional(),
  query: z.string().trim().min(2).max(120),
  location: z.string().trim().min(2).max(120),
  maxResults: z.number().int().min(1).max(10000),
  tag: z.string().trim().max(40).optional(),
  // Hard credit cap for this one search. Required, like --budget in the pilot scripts.
  budget: z.number().int().min(10).max(100000),
});

export default async function searchRoutes(app) {
  const canRun = requireRole('ADMIN', 'MANAGER', 'ANALYST');

  app.post('/api/searches/estimate', { preHandler: app.auth }, async (req) => {
    const b = parse(createSchema.pick({ maxResults: true }), req.body);
    const credits = estimateCredits(b.maxResults);
    return { credits, note: 'Google Maps pages cost 10 credits for 20 places. Real cost can be lower (cached pages are free).' };
  });

  app.post('/api/searches', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const b = parse(createSchema, req.body);
    const need = estimateCredits(b.maxResults);
    if (b.budget < 10) return reply.code(400).send({ error: 'Budget too small' });
    const search = await prisma.search.create({
      data: { userId: req.user.sub, name: b.name || `${b.query} in ${b.location}`, query: b.query, location: b.location, maxResults: b.maxResults, budget: b.budget, tag: cleanTag(b.tag) },
    });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'search.created', target: search.id, meta: { budget: b.budget, estimate: need } } });
    setImmediate(() => runSearch(search.id).catch((e) => app.log.error(e)));
    return reply.code(202).send({ search, estimate: need, warning: b.budget < need ? `Budget ${b.budget} is below the estimate ${need}; the search may stop early.` : null });
  });

  app.get('/api/searches', { preHandler: app.auth }, async (req) => {
    const where = req.user.role === 'ADMIN' ? {} : { userId: req.user.sub };
    return { searches: await prisma.search.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 }) };
  });

  app.get('/api/searches/:id', { preHandler: app.auth }, async (req, reply) => {
    const s = await prisma.search.findUnique({ where: { id: req.params.id } });
    if (!s) return reply.code(404).send({ error: 'Not found' });
    return { search: s };
  });

  app.post('/api/searches/:id/cancel', { preHandler: [app.auth, canRun] }, async (req) => {
    cancelSearch(req.params.id);
    return { ok: true };
  });

  app.patch('/api/searches/:id', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const { saved } = parse(z.object({ saved: z.boolean() }), req.body);
    if (!(await prisma.search.findUnique({ where: { id: req.params.id }, select: { id: true } }))) return reply.code(404).send({ error: 'Not found' });
    return { search: await prisma.search.update({ where: { id: req.params.id }, data: { saved } }) };
  });
}

export { spentToday };
