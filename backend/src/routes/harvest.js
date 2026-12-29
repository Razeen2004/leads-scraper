import { prisma, rawPrisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { listMarkets, savedState, startJob, stopJob, importJob, customId, saveCustom, readCustom, CREDITS_PER_QUERY } from '../lib/harvest.js';
import { getScrapierKey } from '../lib/secrets.js';
import { spentToday } from '../scrapier/budget.js';
import { cleanTag } from '../lib/tags.js';

const clean = (list) => [...new Set(list.map((x) => x.trim()).filter(Boolean))];
const customSchema = z.object({
  location: z.string().trim().min(2).max(80),
  keywords: z.array(z.string().max(60)).transform(clean).refine((a) => a.length >= 1 && a.length <= 20, 'Give between 1 and 20 business types'),
  areas: z.array(z.string().max(80)).transform(clean).refine((a) => a.length >= 1 && a.length <= 300, 'Give between 1 and 300 areas'),
});
const runSchema = z.object({
  runs: z.array(z.object({ market: z.string().min(2).max(40).optional(), custom: customSchema.optional(), budget: z.number().int().min(100).max(5_000_000), contactBudget: z.number().int().min(0).max(1_000_000).default(0) })).min(1).max(20),
  totalCap: z.number().int().min(100).optional(), // across every region in this click
  autoImport: z.boolean().default(true),
});

export default async function harvestRoutes(app) {
  const canRun = requireRole('ADMIN', 'MANAGER');

  // Regions the harvester knows, with what each already has on disk (a run resumes where the last one stopped).
  app.get('/api/harvest/markets', { preHandler: app.auth }, async (req, reply) => {
    let list;
    try { list = await listMarkets(); } catch (e) { return reply.code(503).send({ error: e.message }); }
    return { creditsPerQuery: CREDITS_PER_QUERY, markets: list.map((m) => ({ ...m, saved: savedState(m.id), estimate: m.queries * CREDITS_PER_QUERY })) };
  });

  app.get('/api/harvest/jobs', { preHandler: app.auth }, async () => ({ jobs: (await prisma.harvestJob.findMany({ orderBy: { createdAt: 'desc' }, take: 60 })).map((j) => (j.market.startsWith('custom-') ? { ...j, custom: readCustom(j.market) } : j)) }));

  // What to pre-fill the form with: the workspace's most recent searches (the last place you searched comes first),
  // plus the ready-made area lists, which only fill the areas box and never start anything themselves.
  app.get('/api/harvest/suggest', { preHandler: app.auth }, async () => {
    const rows = await prisma.search.findMany({ orderBy: { createdAt: 'desc' }, take: 60, select: { query: true, location: true, createdAt: true } });
    const seen = new Set(); const recent = [];
    for (const r of rows) {
      const loc = (r.location || '').trim(); const q = (r.query || '').trim();
      if (!loc || !q) continue;
      const k = `${q.toLowerCase()}|${loc.toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      // "dental chicago" searched in "chicago, United States" -> business type "dental"
      const place = loc.split(',')[0].trim().toLowerCase();
      const kw = q.split(/\s+/).filter((w) => w.toLowerCase() !== place).join(' ').trim() || q;
      recent.push({ query: q, keyword: kw, location: loc, at: r.createdAt });
      if (recent.length >= 6) break;
    }
    const presets = await listMarkets().then((l) => l.filter((m) => !m.allCategories || m.id === 'qatar').map((m) => ({ id: m.id, label: m.label, location: m.location, areas: m.areas }))).catch(() => []);
    return { recent, presets };
  });

  // One click, many places: every entry starts at once as its own background process, each with its own credit cap.
  app.post('/api/harvest/jobs', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const b = parse(runSchema, req.body);
    const markets = await listMarkets().catch(() => null);
    if (!markets) return reply.code(503).send({ error: 'Could not start the harvester. Check that Python is installed.' });
    const byId = new Map(markets.map((m) => [m.id, m]));
    const entries = [];
    for (const r of b.runs) {
      if (!r.market === !r.custom) return reply.code(400).send({ error: 'Each entry needs either a ready-made region or a place with business types' });
      if (r.custom) {
        const id = customId(r.custom);
        const c = r.custom;
        entries.push({ ...r, id, label: `${c.keywords.slice(0, 2).join(', ')}${c.keywords.length > 2 ? '…' : ''} · ${c.location}`, queries: c.keywords.length * c.areas.length, tag: cleanTag(`${c.keywords[0]}-${c.location.split(',')[0]}`) });
      } else {
        const m = byId.get(r.market);
        if (!m) return reply.code(400).send({ error: `Unknown region ${r.market}` });
        entries.push({ ...r, id: r.market, label: m.label, queries: m.queries, tag: cleanTag(`harvest-${r.market}`) });
      }
    }
    const ids = entries.map((e) => e.id);
    if (new Set(ids).size !== ids.length) return reply.code(400).send({ error: 'The same place and settings appear twice' });
    if (ids.includes('australia') && ids.some((i) => i.startsWith('australia-'))) return reply.code(400).send({ error: 'Pick either all of Australia or individual states, not both. They search the same places.' });
    if (!(await getScrapierKey())) return reply.code(503).send({ error: 'No Scrapier API key is set. Add one under Data Providers.' });

    // A region's output folder is shared by every workspace, so a running region is exclusive across workspaces.
    const busy = await rawPrisma.harvestJob.findMany({ where: { status: 'RUNNING', market: { in: ids } }, select: { label: true } });
    if (busy.length) return reply.code(409).send({ error: `Already running: ${busy.map((x) => x.label).join(', ')}` });

    const total = b.runs.reduce((n, r) => n + r.budget + r.contactBudget, 0);
    if (b.totalCap && total > b.totalCap) return reply.code(400).send({ error: `The regions add up to ${total.toLocaleString()} credits, over your total cap of ${b.totalCap.toLocaleString()}` });
    // The platform's own daily credit limit applies to the harvester too: credits already used today plus what running harvests may still use plus this click.
    const limit = await prisma.creditLimit.findFirst({ where: { scope: 'GLOBAL' } });
    if (limit?.dailyCredits) {
      const reserved = (await rawPrisma.harvestJob.findMany({ where: { status: 'RUNNING' } })).reduce((n, j) => n + Math.max(0, j.budget + j.contactBudget - j.spent), 0);
      const committed = (await spentToday()) + reserved + total;
      if (committed > limit.dailyCredits) return reply.code(402).send({ error: `This would bring today's credits to about ${committed.toLocaleString()}, over the daily limit of ${limit.dailyCredits.toLocaleString()}. Lower the caps or raise the limit on the API Usage page.` });
    }

    const jobs = [];
    for (const e of entries) {
      if (e.custom) saveCustom(e.id, e.custom);
      const job = await prisma.harvestJob.create({ data: { userId: req.user.sub, market: e.id, label: e.label, budget: e.budget, contactBudget: e.contactBudget, queriesTotal: e.queries, autoImport: b.autoImport, tag: e.tag, outDir: `out_${e.id}` } });
      try { await startJob(job); } catch (err) { await prisma.harvestJob.update({ where: { id: job.id }, data: { status: 'FAILED', error: err.message, finishedAt: new Date() } }); }
      jobs.push(await prisma.harvestJob.findUnique({ where: { id: job.id } }));
    }
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'harvest.started', meta: { regions: entries.map((e) => e.label), credits: total } } });
    return reply.code(202).send({ jobs });
  });

  app.post('/api/harvest/jobs/:id/stop', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const job = await prisma.harvestJob.findUnique({ where: { id: req.params.id } });
    if (!job) return reply.code(404).send({ error: 'Not found' });
    if (job.status !== 'RUNNING') return reply.code(409).send({ error: 'This harvest is not running' });
    stopJob(job);
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'harvest.stopped', target: job.id, meta: { region: job.label } } });
    return { ok: true };
  });

  app.post('/api/harvest/jobs/:id/import', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    if (!(await prisma.harvestJob.findUnique({ where: { id: req.params.id }, select: { id: true } }))) return reply.code(404).send({ error: 'Not found' });
    return importJob(req.params.id);
  });

  app.delete('/api/harvest/jobs/:id', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const job = await prisma.harvestJob.findUnique({ where: { id: req.params.id } });
    if (!job) return reply.code(404).send({ error: 'Not found' });
    if (job.status === 'RUNNING') return reply.code(409).send({ error: 'Stop it first' });
    await prisma.harvestJob.delete({ where: { id: job.id } });
    return { ok: true };
  });
}
