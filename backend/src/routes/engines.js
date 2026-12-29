import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { domainOf } from '../lib/leads.js';
import { ENGINES, isEngine, executeRun } from '../engines/index.js';

export default async function engineRoutes(app) {
  const canRun = requireRole('ADMIN', 'MANAGER', 'ANALYST');

  app.get('/api/engines', { preHandler: app.auth }, async () => ({ engines: Object.entries(ENGINES).map(([id, e]) => ({ id, label: e.label })) }));

  // Dry run: the validated input and the credits it will cost. Nothing is spent.
  app.post('/api/engines/:engine/estimate', { preHandler: app.auth }, async (req, reply) => {
    if (!isEngine(req.params.engine)) return reply.code(404).send({ error: 'Unknown engine' });
    const e = ENGINES[req.params.engine];
    const input = parse(e.input, req.body?.input ?? {});
    return { credits: e.estimate(input), input };
  });

  app.post('/api/engines/:engine/runs', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    if (!isEngine(req.params.engine)) return reply.code(404).send({ error: 'Unknown engine' });
    const e = ENGINES[req.params.engine];
    const body = parse(z.object({ input: z.any(), budget: z.number().int().min(10).max(5000).optional(), label: z.string().max(120).optional() }), req.body);
    const input = parse(e.input, body.input);
    const est = e.estimate(input);
    const budget = body.budget ?? est;
    if (budget < est) return reply.code(400).send({ error: `This run needs about ${est} credits but the budget is ${budget}` });
    const run = await prisma.engineRun.create({ data: { userId: req.user.sub, engine: req.params.engine, input, budget, label: body.label || '' } });
    setImmediate(() => executeRun(run.id).catch((err) => app.log.error(err)));
    return reply.code(202).send({ run, estimate: est });
  });

  app.get('/api/engines/runs', { preHandler: app.auth }, async (req) => {
    const q = parse(z.object({ engine: z.string().optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }), req.query);
    return { runs: await prisma.engineRun.findMany({ where: q.engine ? { engine: q.engine } : {}, orderBy: { createdAt: 'desc' }, take: q.limit }) };
  });

  app.get('/api/engines/runs/:id', { preHandler: app.auth }, async (req, reply) => {
    const run = await prisma.engineRun.findUnique({ where: { id: req.params.id } });
    if (!run) return reply.code(404).send({ error: 'Not found' });
    const records = await prisma.engineRecord.findMany({ where: { runId: run.id }, orderBy: [{ score: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }], take: 500 });
    return { run, records };
  });

  // Advertisers looked up so far: the newest finished run per advertiser, with the ads it found.
  app.get('/api/advertisers', { preHandler: app.auth }, async () => {
    const runs = await prisma.engineRun.findMany({ where: { engine: 'ads', status: 'DONE' }, orderBy: { createdAt: 'desc' }, take: 200 });
    const seen = new Set();
    const latest = runs.filter((r) => { const k = String(r.input?.advertiser || '').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 60);
    const records = await prisma.engineRecord.findMany({ where: { runId: { in: latest.map((r) => r.id) }, kind: 'ad' }, orderBy: { score: { sort: 'desc', nulls: 'last' } } });
    const by = new Map();
    for (const rec of records) { const a = by.get(rec.runId) || []; if (a.length < 150) a.push(rec.data); by.set(rec.runId, a); }
    return { advertisers: latest.map((r) => ({ runId: r.id, at: r.createdAt, input: r.input, summary: r.summary, spent: r.spent, ads: by.get(r.id) || [] })) };
  });

  // Domain analyses: the newest finished analysis per domain and market, with its keyword ranks and AI answer checks.
  app.get('/api/seo/analyses', { preHandler: app.auth }, async () => {
    const runs = await prisma.engineRun.findMany({ where: { engine: 'seo', status: 'DONE', input: { path: ['mode'], equals: 'analyse' } }, orderBy: { createdAt: 'desc' }, take: 200 });
    const seen = new Set();
    const latest = runs.filter((r) => { const k = `${r.summary?.domain}|${r.summary?.country}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40);
    const records = await prisma.engineRecord.findMany({ where: { runId: { in: latest.map((r) => r.id) } }, orderBy: { createdAt: 'asc' } });
    return { analyses: latest.map((r) => ({ runId: r.id, at: r.createdAt, input: r.input, summary: r.summary, spent: r.spent, ranks: records.filter((x) => x.runId === r.id && x.kind === 'rank').map((x) => x.data), geo: records.filter((x) => x.runId === r.id && x.kind === 'geo').map((x) => x.data) })) };
  });

  // Job postings found by finished jobs runs, newest first, with each company's opening count and score.
  app.get('/api/jobs/postings', { preHandler: app.auth }, async () => {
    const runs = await prisma.engineRun.findMany({ where: { engine: 'jobs', status: 'DONE' }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, createdAt: true } });
    const ids = runs.map((r) => r.id);
    const at = new Map(runs.map((r) => [r.id, r.createdAt]));
    const records = await prisma.engineRecord.findMany({ where: { runId: { in: ids }, kind: { in: ['job', 'company'] } }, orderBy: { createdAt: 'desc' }, take: 1500 });
    const co = new Map();
    for (const r of records) if (r.kind === 'company' && !co.has(r.key)) co.set(r.key, r.data);
    const seen = new Set();
    const postings = [];
    for (const r of records) {
      if (r.kind !== 'job' || seen.has(r.key)) continue;
      seen.add(r.key);
      const c = co.get(String(r.data.company || '').toLowerCase());
      postings.push({ ...r.data, foundAt: at.get(r.runId), openings: c?.openings ?? 1, companyScore: c?.score ?? null });
    }
    return { postings: postings.slice(0, 500) };
  });

  // Saves a hiring company as a lead (under a per-user "From job postings" search that never spends credits).
  app.post('/api/jobs/leads', { preHandler: [app.auth, canRun] }, async (req) => {
    const b = parse(z.object({ company: z.string().trim().min(1).max(200), website: z.string().max(300).optional(), location: z.string().max(200).optional(), score: z.number().int().min(0).max(100).default(50), titles: z.array(z.string().max(200)).max(10).default([]) }), req.body);
    let search = await prisma.search.findFirst({ where: { userId: req.user.sub, name: 'From job postings' } });
    if (!search) search = await prisma.search.create({ data: { userId: req.user.sub, name: 'From job postings', query: 'job postings', location: b.location || '', maxResults: 0, budget: 0, status: 'DONE', finishedAt: new Date() } });
    const placeId = `job:${b.company.toLowerCase()}`;
    const exists = await prisma.lead.findUnique({ where: { searchId_placeId: { searchId: search.id, placeId } } });
    if (exists) return { lead: exists, added: false };
    const website = b.website || '';
    const lead = await prisma.lead.create({ data: { searchId: search.id, placeId, name: b.company, address: b.location || '', website, domain: website ? domainOf(website) : '', score: b.score, signals: [`Hiring: ${b.titles.slice(0, 3).join(', ')}`] } });
    return { lead, added: true };
  });
}
