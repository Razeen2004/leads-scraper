import { Prisma } from '@prisma/client';
import { prisma, rawPrisma, withWorkspace } from '../db.js';
import { scrapierCall, BudgetExceeded } from '../scrapier/client.js';
import { runSearch, cancelSearch, estimateCredits } from './searchRunner.js';
import { executeRun, ENGINES } from '../engines/index.js';
import { cleanTag } from './tags.js';
import { summariseAudit, scoreLead } from './leads.js';
import { nextRun } from './schedule.js';
import { notify, checkCreditAlerts } from './notify.js';

const MISSED_GRACE_MS = 60 * 60 * 1000; // a run missed by more than an hour (server was off) is skipped, not replayed

// Runs one task now and records a TaskRun with a log. Never throws. Everything it reads or writes is in the task's own workspace.
export async function runTask(taskId, opts = {}) {
  const t = await rawPrisma.task.findUnique({ where: { id: taskId }, select: { workspaceId: true } });
  if (!t) return null;
  return withWorkspace(t.workspaceId, () => runTaskIn(taskId, opts));
}

const stops = new Set(); // task ids the user asked to stop; checked between leads
export const requestStop = (taskId) => stops.add(taskId);
const stopped = (t) => stops.has(t.id);

async function runTaskIn(taskId, { manual = false } = {}) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return null;
  if (await prisma.taskRun.findFirst({ where: { taskId, status: 'RUNNING' } })) return null;
  stops.delete(taskId);
  const run = await prisma.taskRun.create({ data: { taskId, manual } });
  const lines = [];
  const log = async (lv, m) => { lines.push({ t: new Date().toISOString(), lv, m }); await prisma.taskRun.update({ where: { id: run.id }, data: { log: lines } }); };
  // Live numbers for the dashboard: credits spent and what has been found so far. Written at most about once a second.
  let lastWrite = 0;
  const progress = async (spent, result) => {
    if (Date.now() - lastWrite < 900) return;
    lastWrite = Date.now();
    await prisma.taskRun.update({ where: { id: run.id }, data: { spent, result } }).catch(() => {});
  };
  let status = 'DONE', spent = 0, result = {};
  try {
    await log('INFO', `Task started · budget ${task.budget} credits`);
    ({ spent, result, status } = await runKind(task, log, progress));
    if (stops.has(taskId)) await log('WARN', 'Stopped by a user');
  } catch (e) {
    status = 'FAILED';
    await log('ERROR', e.message);
  }
  stops.delete(taskId);
  await log(status === 'DONE' ? 'INFO' : 'ERROR', `Task ${status === 'DONE' ? 'finished' : 'stopped'} · ${spent} credits used`);
  await prisma.taskRun.update({ where: { id: run.id }, data: { status, spent, result, log: lines, finishedAt: new Date() } });
  const once = task.sched.freq === 'ONCE' || task.sched.freq === 'NOW';
  await prisma.task.update({ where: { id: taskId }, data: { lastRunAt: new Date(), lastStatus: status, nextRunAt: once ? null : nextRun(task.sched), ...(once && !manual ? { paused: true } : {}) } });
  if (status === 'FAILED') await notify('task', { title: 'Task failed', body: `“${task.name}” stopped after ${spent} credits. See the run log for why.`, href: '/tasks', cta: 'Open task', userId: task.userId });
  await prisma.activityLog.create({ data: { userId: task.userId, action: `task.${status.toLowerCase()}`, target: taskId, meta: { name: task.name, spent } } });
  return run.id;
}

export const STEP_TYPES = ['LEAD', 'AUDIT', 'SEO', 'GEO', 'JOBS', 'SALES', 'ADS'];

async function runKind(task, log, progress) {
  switch (task.type) {
    case 'LEAD': return leadTask(task, log, progress);
    case 'AUDIT': return auditTask(task, log, progress);
    case 'ADS': return task.config.tag || task.config.collectionId ? perLeadTask(task, log, progress, 'ads') : adsTask(task, log, progress);
    case 'SEO': return perLeadTask(task, log, progress, 'seo');
    case 'GEO': return perLeadTask(task, log, progress, 'geo');
    case 'JOBS': return perLeadTask(task, log, progress, 'jobs');
    case 'SALES': return perLeadTask(task, log, progress, 'sales');
    case 'PIPELINE': return pipelineTask(task, log, progress);
    default: throw new Error(`Unknown task type ${task.type}`);
  }
}

// Which leads a task works on: those carrying its tag and/or in its collection (neither = every lead in the workspace).
function leadWhere(config) {
  const where = {};
  const tag = cleanTag(config.tag);
  if (tag) where.tags = { has: tag };
  if (config.collectionId) where.collections = { some: { collectionId: config.collectionId } };
  return where;
}
const scopeText = (config) => [cleanTag(config.tag) && `tag “${cleanTag(config.tag)}”`, config.collectionId && 'the chosen collection'].filter(Boolean).join(' in ') || 'all leads';

async function leadTask(task, log, progress) {
  const { query, location, maxResults } = task.config;
  const tag = cleanTag(task.config.tag);
  const budget = Math.max(10, Math.floor(task.budget / 10) * 10);
  const search = await prisma.search.create({ data: { userId: task.userId, name: `${task.name} (scheduled)`, query, location, maxResults, budget, tag } });
  await log('INFO', `Searching “${query}” in ${location} · up to ${maxResults} results (about ${estimateCredits(maxResults)} credits)${tag ? ` · tagging leads “${tag}”` : ''}`);
  // runSearch pages through Google Maps and writes leads as it goes; we mirror its counters into the task run every second or so.
  const watch = setInterval(async () => {
    if (stopped(task)) cancelSearch(search.id);
    const s = await prisma.search.findUnique({ where: { id: search.id }, select: { found: true, spent: true } }).catch(() => null);
    if (s) progress(s.spent, { stage: 'Finding leads', found: s.found, target: maxResults, searchId: search.id, tag });
  }, 1000);
  try { await runSearch(search.id); } finally { clearInterval(watch); }
  const s = await prisma.search.findUnique({ where: { id: search.id } });
  await log('INFO', `${s.found} new businesses saved${s.error ? ' · ' + s.error : ''}`);
  return { spent: s.spent, status: s.status === 'FAILED' ? 'FAILED' : 'DONE', result: { stage: 'Finding leads', found: s.found, target: maxResults, searchId: s.id, tag } };
}

// Picks up to `limit` leads in scope that still need something (`need` decides), best score first, reading the table in pages.
async function pickLeads(where, limit, need, select) {
  const out = [];
  for (let skip = 0; out.length < limit; skip += 500) {
    const page = await prisma.lead.findMany({ where, orderBy: [{ score: 'desc' }, { id: 'asc' }], skip, take: 500, select });
    if (!page.length) break;
    for (const l of page) if (need(l) && out.length < limit) out.push(l);
    if (page.length < 500) break;
  }
  return out;
}

async function auditTask(task, log, progress) {
  const limit = task.config.limit || 20;
  const run = await prisma.engineRun.create({ data: { userId: task.userId, engine: 'audit', label: task.name, input: { limit }, budget: task.budget, status: 'RUNNING', startedAt: new Date() } });
  const where = { ...leadWhere(task.config), audit: { equals: Prisma.DbNull }, website: { not: '' } };
  if (task.config.collectionId && !(await prisma.collection.findUnique({ where: { id: task.config.collectionId }, select: { id: true } }))) throw new Error('The collection this task audits no longer exists. Edit or delete the task.');
  const leads = await prisma.lead.findMany({ where, orderBy: [{ score: 'desc' }, { id: 'asc' }], take: limit });
  await log('INFO', `${leads.length} leads without an audit selected (${scopeText(task.config)})`);
  let done = 0, failed = 0, note = null;
  for (const lead of leads) {
    if (stopped(task)) break;
    try {
      const data = await scrapierCall('seo', lead.website, { userId: task.userId, run });
      const audit = summariseAudit(data);
      if (!audit) { failed++; await log('WARN', `${lead.domain || lead.name}: audit failed, no charge`); continue; }
      const { score, signals } = scoreLead(lead, audit);
      await prisma.lead.update({ where: { id: lead.id }, data: { audit, score, signals } });
      done++;
      await log('INFO', `${lead.domain || lead.name}: health ${audit.health}`);
    } catch (e) {
      if (e instanceof BudgetExceeded) { note = e.message; await log('WARN', `Stopped: ${e.message}`); break; }
      throw e;
    } finally { await progress(run.spent, { stage: 'Auditing websites', audited: done, failed, total: leads.length }); }
  }
  const fresh = await prisma.engineRun.update({ where: { id: run.id }, data: { status: 'DONE', finishedAt: new Date(), note, summary: { audited: done, failed } } });
  return { spent: fresh.spent, status: done === 0 && failed > 0 ? 'FAILED' : 'DONE', result: { stage: 'Auditing websites', audited: done, failed, total: leads.length } };
}

const cityOf = (address, fallback = '') => {
  const p = String(address || '').split(',').map((x) => x.trim()).filter(Boolean);
  const c = p.length >= 3 ? p[p.length - 3] : p[1] || '';
  return (c && !/\d/.test(c) ? c : '') || String(fallback).split(',')[0].trim();
};

// One engine run per lead. `build` turns a lead into that engine's input (null = cannot, skip); `kind` is where the answer is stored on the lead.
const PER_LEAD = {
  seo: { engine: 'seo', label: 'SEO analysis', stage: 'SEO analysis', needs: 'a website',
    build: (l, c, loc) => l.domain && { mode: 'analyse', domain: l.domain, country: c.country || 'us', keywords: [`${l.category || 'business'} ${cityOf(l.address, loc)}`.trim(), `best ${l.category || 'business'} ${cityOf(l.address, loc)}`.trim()].filter((x) => x.length >= 2) } },
  geo: { engine: 'seo', label: 'GEO (AI search) check', stage: 'GEO check', needs: 'a website',
    build: (l, c, loc) => l.domain && { mode: 'geo', domain: l.domain, country: c.country || 'us', query: `best ${l.category || 'business'} in ${cityOf(l.address, loc) || 'my area'}` } },
  jobs: { engine: 'jobs', label: 'Hiring signals', stage: 'Job openings',
    build: (l, c, loc) => ({ query: l.name.slice(0, 120), location: cityOf(l.address, loc), sources: c.sources?.length ? c.sources : ['indeed'], pages: 1 }) },
  sales: { engine: 'sales', label: 'Sales intelligence', stage: 'Sales intelligence',
    build: (l, c) => ({ company: l.name.slice(0, 200), ...(l.domain ? { domain: l.domain } : {}), sources: c.sources?.length ? c.sources : ['crunchbase', 'trustpilot'] }) },
  ads: { engine: 'ads', label: 'Advertising scan', stage: 'Advertising scan',
    build: (l, c) => ({ advertiser: l.name.slice(0, 200), ...(l.domain ? { domain: l.domain } : {}), platforms: c.platforms?.length ? c.platforms : ['meta', 'google'], country: (c.country || 'us').toUpperCase() }) },
};

async function perLeadTask(task, log, progress, kind) {
  const spec = PER_LEAD[kind];
  const eng = ENGINES[spec.engine];
  const limit = task.config.limit || 20;
  const c = task.config;
  const loc = c.location || '';
  const where = leadWhere(c);
  const inputs = new Map();
  const leads = await pickLeads(where, limit, (l) => {
    if (l.intel?.[kind]) return false;
    let input = null;
    try { const raw = spec.build(l, c, loc); input = raw ? eng.input.parse(raw) : null; } catch { input = null; }
    if (input) inputs.set(l.id, input);
    return !!input;
  }, { id: true, name: true, category: true, address: true, domain: true, website: true, intel: true });
  await log('INFO', `${leads.length} leads need ${spec.label.toLowerCase()} (${scopeText(c)})${spec.needs ? `; leads without ${spec.needs} are skipped` : ''}`);
  let done = 0, failed = 0, spent = 0, committed = 0, next = 0, note = null;
  const report = () => progress(spent, { stage: spec.stage, done, failed, total: leads.length });
  const worker = async () => {
    while (next < leads.length && !note && !stopped(task)) {
      const lead = leads[next++];
      const input = inputs.get(lead.id);
      const est = eng.estimate(input);
      if (committed + est > task.budget) { note = `the next lookup needs ${est} credits and the budget has ${Math.max(0, task.budget - committed)} left`; await log('WARN', `Stopped: ${note}`); break; }
      committed += est;
      const run = await prisma.engineRun.create({ data: { userId: task.userId, engine: spec.engine, label: `${spec.label}: ${lead.name}`.slice(0, 120), input, budget: est } });
      await executeRun(run.id);
      const r = await prisma.engineRun.findUnique({ where: { id: run.id } });
      spent += r.spent; committed += r.spent - est;
      if (r.status === 'DONE') {
        done++;
        await prisma.lead.update({ where: { id: lead.id }, data: { intel: { ...(lead.intel || {}), [kind]: { at: new Date().toISOString(), runId: r.id, summary: r.summary } } } });
        await log('INFO', `${lead.name}: ${spec.label.toLowerCase()} done`);
      } else { failed++; await log('WARN', `${lead.name}: ${r.note || 'failed'}`); }
      await report();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  await report();
  return { spent, status: done === 0 && failed > 0 ? 'FAILED' : 'DONE', result: { stage: spec.stage, done, failed, total: leads.length } };
}

// A pipeline runs steps in order on the same tagged leads, e.g. find leads -> audit websites -> SEO -> sales.
// The whole pipeline shares one credit budget; each step may only spend what is left.
async function pipelineTask(task, log, progress) {
  const steps = task.config.steps || [];
  const tag = cleanTag(task.config.tag) || cleanTag(task.name);
  const out = [];
  let spent = 0, status = 'DONE';
  for (const [i, st] of steps.entries()) {
    if (stopped(task)) break;
    const left = task.budget - spent;
    if (left < 10) { await log('WARN', `Pipeline stopped before step ${i + 1} (${st.type}): out of budget`); break; }
    await log('INFO', `Step ${i + 1} of ${steps.length}: ${st.type}`);
    const sub = { ...task, type: st.type, budget: left, config: { ...task.config, ...st.config, tag } };
    delete sub.config.steps;
    const onProgress = (s, r) => progress(spent + s, { stage: `Step ${i + 1}/${steps.length} · ${r.stage || st.type}`, steps: out.concat({ type: st.type, running: true, ...r }), tag });
    const r = await runKind(sub, log, onProgress);
    spent += r.spent;
    out.push({ type: st.type, status: r.status, spent: r.spent, ...r.result });
    await progress(spent, { stage: `Step ${i + 1}/${steps.length} done`, steps: out, tag });
    if (r.status === 'FAILED') { status = 'FAILED'; await log('ERROR', `Step ${i + 1} (${st.type}) failed; later steps were not run`); break; }
  }
  return { spent, status, result: { stage: 'Finished', steps: out, tag } };
}

async function adsTask(task, log, progress) {
  const limit = task.config.limit || 10;
  const prev = await prisma.engineRun.findMany({ where: { engine: 'ads', status: 'DONE' }, orderBy: { createdAt: 'desc' }, take: 200 });
  const seen = new Set();
  const targets = prev.filter((r) => { const k = String(r.input?.advertiser || '').toLowerCase(); return seen.has(k) ? false : seen.add(k); }).slice(0, limit);
  await log('INFO', `${targets.length} advertisers to refresh`);
  let spent = 0, refreshed = 0;
  for (const t of targets) {
    if (stopped(task)) break;
    const need = (t.input.platforms?.length || 1) * 10;
    if (spent + need > task.budget) { await log('WARN', `Stopped: the next lookup needs ${need} credits and the budget has ${task.budget - spent} left`); break; }
    const r = await prisma.engineRun.create({ data: { userId: task.userId, engine: 'ads', label: t.label, input: t.input, budget: need } });
    await executeRun(r.id);
    const done = await prisma.engineRun.findUnique({ where: { id: r.id } });
    spent += done.spent; refreshed++;
    await log(done.status === 'DONE' ? 'INFO' : 'WARN', `${t.input.advertiser}: ${done.status === 'DONE' ? (done.summary?.totalAds ?? 0) + ' ads' : done.note || 'failed'}`);
    await progress(spent, { stage: 'Refreshing advertisers', refreshed, total: targets.length });
  }
  return { spent, status: 'DONE', result: { stage: 'Refreshing advertisers', refreshed, total: targets.length } };
}

// Checks for due tasks every 30 seconds. Overlapping runs of one task are prevented inside runTask.
export function startScheduler(logger) {
  const tick = async () => {
    try {
      const now = new Date();
      await checkCreditAlerts();
      const due = await rawPrisma.task.findMany({ where: { paused: false, nextRunAt: { lte: now } } });
      for (const t of due) {
        if (now - t.nextRunAt > MISSED_GRACE_MS) { await rawPrisma.task.update({ where: { id: t.id }, data: { nextRunAt: nextRun(t.sched) } }); continue; }
        runTask(t.id).catch((e) => logger?.error(e));
      }
    } catch (e) { logger?.error(e); }
  };
  const timer = setInterval(tick, 30_000);
  timer.unref();
  return () => clearInterval(timer);
}

export async function failStaleTaskRuns() {
  await prisma.taskRun.updateMany({ where: { status: 'RUNNING' }, data: { status: 'FAILED', finishedAt: new Date() } });
}
