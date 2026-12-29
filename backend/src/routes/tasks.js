import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { nextRun } from '../lib/schedule.js';
import { runTask, requestStop } from '../lib/tasks.js';
import { cleanTag } from '../lib/tags.js';
import { estimateCredits } from '../lib/searchRunner.js';

const sched = z.object({ freq: z.enum(['NOW', 'ONCE', 'DAILY', 'WEEKLY', 'MONTHLY']), days: z.array(z.number().int().min(0).max(6)).max(7).default([1]), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('00:00') });
const base = { name: z.string().trim().min(1).max(120), budget: z.number().int().min(10).max(1000000), sched };
const MAX_LEADS = 10000;
const tag = z.string().trim().max(40).optional();
const LIST_TYPES = ['AUDIT', 'SEO', 'GEO', 'JOBS', 'SALES', 'ADS'];
// What a task that works on existing leads needs: how many, and which (a tag, a collection, or neither = all).
const scope = { limit: z.number().int().min(1).max(MAX_LEADS), tag, collectionId: z.string().min(1).max(40).optional(), location: z.string().trim().max(120).optional(), country: z.string().trim().length(2).optional(), sources: z.array(z.string()).max(3).optional(), platforms: z.array(z.enum(['meta', 'google', 'tiktok', 'linkedin'])).max(4).optional() };
const leadCfg = z.object({ query: z.string().trim().min(2).max(120), location: z.string().trim().min(2).max(120), maxResults: z.number().int().min(20).max(MAX_LEADS), tag });
const step = z.object({ type: z.enum(['LEAD', ...LIST_TYPES.filter((t) => t !== 'ADS'), 'ADS']) });
const createSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('LEAD'), config: leadCfg }),
  ...LIST_TYPES.map((t) => z.object({ ...base, type: z.literal(t), config: z.object(scope) })),
  z.object({ ...base, type: z.literal('PIPELINE'), config: z.object({ ...scope, query: z.string().trim().min(2).max(120).optional(), maxResults: z.number().int().min(20).max(MAX_LEADS).optional(), steps: z.array(step).min(1).max(7) }) }),
]).superRefine((v, ctx) => {
  if (v.type !== 'PIPELINE') return;
  const kinds = v.config.steps.map((s) => s.type);
  if (kinds.includes('LEAD') && (!v.config.query || !v.config.location || !v.config.maxResults)) ctx.addIssue({ code: 'custom', path: ['config'], message: 'A pipeline that finds leads needs a keyword, a place and a result count' });
  if (kinds.indexOf('LEAD') > 0) ctx.addIssue({ code: 'custom', path: ['config', 'steps'], message: 'Finding leads has to be the first step' });
  if (kinds.filter((k) => k === 'LEAD').length > 1) ctx.addIssue({ code: 'custom', path: ['config', 'steps'], message: 'Only one step can find leads' });
});

// Rough credits one run can cost, for the "budget is below the estimate" warning.
const PER_LEAD_COST = { AUDIT: 10, SEO: 40, GEO: 20, JOBS: 10, SALES: 40, ADS: 20 };
const estimateRun = (b) => {
  if (b.type === 'LEAD') return estimateCredits(b.config.maxResults);
  if (b.type === 'PIPELINE') return b.config.steps.reduce((n, s) => n + (s.type === 'LEAD' ? estimateCredits(b.config.maxResults) : Math.min(b.config.limit, s.type === 'LEAD' ? 0 : b.config.limit) * PER_LEAD_COST[s.type]), 0);
  return b.config.limit * PER_LEAD_COST[b.type];
};

export default async function taskRoutes(app) {
  const canEdit = requireRole('ADMIN', 'MANAGER'); // scheduling spends credits unattended, so it is a manager's call (see Team > Roles)

  app.get('/api/tasks', { preHandler: app.auth }, async () => {
    const tasks = await prisma.task.findMany({ orderBy: { createdAt: 'desc' }, include: { runs: { orderBy: { startedAt: 'desc' }, take: 1, select: { id: true, status: true, spent: true, result: true, startedAt: true, finishedAt: true, manual: true } }, user: { select: { name: true } } } });
    return { tasks: tasks.map(({ runs, ...t }) => ({ ...t, lastRun: runs[0] || null, status: runs[0]?.status === 'RUNNING' ? 'Running' : t.paused ? 'Paused' : t.lastStatus === 'FAILED' ? 'Failed' : !t.nextRunAt && t.lastRunAt ? 'Completed' : 'Scheduled' })) };
  });

  // "When would this schedule first run?" for the wizard, in the server's own time zone (schedules use server time).
  app.post('/api/tasks/next-run', { preHandler: app.auth }, async (req) => {
    const s = parse(sched, req.body);
    return { nextRunAt: nextRun(s), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  });

  app.post('/api/tasks', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const { runNow, ...input } = req.body && typeof req.body === 'object' ? req.body : {};
    const b = parse(createSchema, input);
    const est = estimateRun(b);
    const warning = b.budget < est ? `Budget ${b.budget} is below the estimate ${est}; runs may stop early.` : null;
    const cid = b.config.collectionId;
    if (cid && !(await prisma.collection.findUnique({ where: { id: cid }, select: { id: true } }))) return reply.code(400).send({ error: 'That collection was not found in this workspace' });
    const config = { ...b.config };
    if (config.tag !== undefined) { config.tag = cleanTag(config.tag) || undefined; if (!config.tag) delete config.tag; }
    if (b.type === 'PIPELINE' && !config.tag) config.tag = cleanTag(b.name) || undefined;
    const task = await prisma.task.create({ data: { ...b, config, userId: req.user.sub, nextRunAt: b.sched.freq === 'NOW' ? null : nextRun(b.sched) } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'task.created', target: task.id, meta: { name: task.name } } });
    if (runNow === true || b.sched.freq === 'NOW') runTask(task.id, { manual: true }).catch((e) => app.log.error(e));
    return reply.code(201).send({ task, warning, started: runNow === true || b.sched.freq === 'NOW', estimate: est });
  });

  app.post('/api/tasks/:id/stop', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const t = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!t) return reply.code(404).send({ error: 'Not found' });
    requestStop(t.id);
    return { ok: true };
  });

  app.patch('/api/tasks/:id', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const b = parse(z.object({ paused: z.boolean().optional(), name: z.string().trim().min(1).max(120).optional() }), req.body);
    const cur = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!cur) return reply.code(404).send({ error: 'Not found' });
    const data = { ...b };
    if (b.paused === false) data.nextRunAt = nextRun(cur.sched); // resuming schedules the next future run, never a replay
    const task = await prisma.task.update({ where: { id: cur.id }, data });
    if (b.paused !== undefined) await prisma.activityLog.create({ data: { userId: req.user.sub, action: b.paused ? 'task.paused' : 'task.resumed', target: cur.id, meta: { name: cur.name } } });
    return { task };
  });

  app.delete('/api/tasks/:id', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const cur = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!cur) return reply.code(404).send({ error: 'Not found' });
    await prisma.task.delete({ where: { id: cur.id } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'task.deleted', target: cur.id, meta: { name: cur.name } } });
    return { ok: true };
  });

  app.post('/api/tasks/:id/run', { preHandler: [app.auth, canEdit] }, async (req, reply) => {
    const t = await prisma.task.findUnique({ where: { id: req.params.id } });
    if (!t) return reply.code(404).send({ error: 'Not found' });
    if (await prisma.taskRun.findFirst({ where: { taskId: t.id, status: 'RUNNING' } })) return reply.code(409).send({ error: 'This task is already running' });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'task.started', target: t.id, meta: { name: t.name } } });
    runTask(t.id, { manual: true }).catch((e) => app.log.error(e));
    return reply.code(202).send({ ok: true });
  });

  app.get('/api/tasks/runs', { preHandler: app.auth }, async (req) => ({
    runs: await prisma.taskRun.findMany({ where: { task: { workspaceId: req.user.ws } }, orderBy: { startedAt: 'desc' }, take: 50, select: { id: true, taskId: true, startedAt: true, finishedAt: true, status: true, spent: true, result: true, task: { select: { name: true, type: true } } } }),
  }));

  app.get('/api/tasks/:id/log', { preHandler: app.auth }, async (req, reply) => {
    if (!(await prisma.task.findUnique({ where: { id: req.params.id }, select: { id: true } }))) return reply.code(404).send({ error: 'Not found' });
    return { run: await prisma.taskRun.findFirst({ where: { taskId: req.params.id }, orderBy: { startedAt: 'desc' } }) };
  });
}
