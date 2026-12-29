// Runs the Python harvester (houston-web-leads/harvest.py) as background processes, one per market, and mirrors their progress into HarvestJob rows.
// The processes are detached, so they survive a backend restart; the monitor re-attaches by pid.
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { prisma, rawPrisma, withWorkspace } from '../db.js';
import { config } from '../config.js';
import { getScrapierKey } from './secrets.js';
import { importLeadsCsv } from './importer.js';

// The harvester scripts ship in the repo (harvester/). HARVEST_DIR can point somewhere else, HARVEST_OUT_DIR moves only the output.
export const harvestDir = () => config.HARVEST_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../harvester');
const outRoot = () => config.HARVEST_OUT_DIR || harvestDir();
export const CREDITS_PER_QUERY = 540; // observed on Australia: roughly 540 credits per search query once audits are included

// On Windows `python` can be a launcher stub that hands over to the real interpreter and exits, which would make a healthy
// harvest look dead. Ask it where the real interpreter is and run that directly.
let pythonPath = null;
async function python() {
  if (pythonPath) return pythonPath;
  pythonPath = await new Promise((resolve) => {
    execFile(config.PYTHON_BIN, ['-c', 'import sys;print(sys.executable)'], { timeout: 15_000, windowsHide: true }, (err, out) => resolve(!err && out.trim() ? out.trim() : config.PYTHON_BIN));
  });
  return pythonPath;
}

let marketCache = { at: 0, list: null };
export async function listMarkets() {
  if (marketCache.list && Date.now() - marketCache.at < 10 * 60_000) return marketCache.list;
  const bin = await python();
  return new Promise((resolve, reject) => {
    execFile(bin, ['harvest.py', '--list-markets'], { cwd: harvestDir(), timeout: 30_000, windowsHide: true }, (err, out) => {
      if (err) return reject(new Error('Could not start the harvester. Check that Python is installed and HARVEST_DIR points at houston-web-leads.'));
      try { marketCache = { at: Date.now(), list: JSON.parse(out) }; resolve(marketCache.list); } catch { reject(new Error('The harvester returned an unreadable market list')); }
    });
  });
}

export const outDirOf = (market) => path.join(outRoot(), `out_${market}`);

// A custom harvest is any place plus any business types, so its settings live beside its output: out_custom-.../custom.json.
const slug = (t, n) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, n) || 'x';
export function customId({ location, keywords, areas }) {
  const h = createHash('sha1').update(JSON.stringify([location, keywords, areas])).digest('hex').slice(0, 6);
  return `custom-${slug(keywords[0], 16)}-${slug(location, 16)}-${h}`;
}
export function saveCustom(id, params) {
  fs.mkdirSync(outDirOf(id), { recursive: true });
  fs.writeFileSync(path.join(outDirOf(id), 'custom.json'), JSON.stringify(params));
}
export function readCustom(id) {
  try { return JSON.parse(fs.readFileSync(path.join(outDirOf(id), 'custom.json'), 'utf8')); } catch { return null; }
}

// What a market already has on disk, so the page can say "resumes from 66 of 1820 queries".
export function savedState(market) {
  try {
    const st = JSON.parse(fs.readFileSync(path.join(outDirOf(market), 'harvest_state.json'), 'utf8'));
    return { done: Array.isArray(st.done) ? st.done.length : Object.keys(st.done || {}).length, leads: Object.keys(st.leads || {}).length };
  } catch { return null; }
}

const alive = (pid) => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const stopRequested = new Set();
const importing = new Set();

function killTree(pid) {
  if (process.platform === 'win32') execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
  else { try { process.kill(-pid, 'SIGTERM'); } catch { try { process.kill(pid, 'SIGTERM'); } catch { /* already gone */ } } }
}

export async function startJob(job) {
  const key = await getScrapierKey();
  if (!key) throw Object.assign(new Error('No Scrapier API key is set. Add one under Data Providers.'), { statusCode: 503 });
  const dir = harvestDir();
  const out = outDirOf(job.market);
  fs.mkdirSync(out, { recursive: true });
  // A state of Australia starts with everything the all-Australia run already paid for.
  const shared = path.join(outRoot(), 'out_australia', 'cache');
  if (job.market.startsWith('australia-') && !fs.existsSync(path.join(out, 'cache')) && fs.existsSync(shared)) fs.cpSync(shared, path.join(out, 'cache'), { recursive: true });
  const log = fs.openSync(path.join(out, 'run.log'), 'a');
  fs.writeSync(log, `--- started from the dashboard ${new Date().toISOString()} · budget ${job.budget}${job.contactBudget ? ` · email crawl ${job.contactBudget}` : ''}\n`);
  const custom = job.market.startsWith('custom-') ? readCustom(job.market) : null;
  if (job.market.startsWith('custom-') && !custom) throw new Error('This custom harvest lost its settings file. Start it again from the form.');
  const args = ['harvest.py', '--market', custom ? 'custom' : job.market, '--target', '1000000', '--budget', String(job.budget), '--workers', '6', '--out', path.relative(dir, out)];
  if (custom) args.push('--location', custom.location, '--keywords', custom.keywords.join('|'), '--areas', custom.areas.join('|'));
  if (job.contactBudget > 0) args.push('--contact-budget', String(job.contactBudget));
  const child = spawn(await python(), args, { cwd: dir, detached: true, windowsHide: true, stdio: ['ignore', log, log], env: { ...process.env, SCRAPIER_API_KEY: key, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' } });
  child.on('error', () => {});
  child.unref();
  fs.closeSync(log);
  await rawPrisma.harvestJob.update({ where: { id: job.id }, data: { status: 'RUNNING', pid: child.pid, startedAt: new Date(), phase: 'discovery' } });
  return child.pid;
}

export function stopJob(job) {
  stopRequested.add(job.id);
  if (job.pid) killTree(job.pid);
}

function tailOf(file, bytes = 96 * 1024) {
  try {
    const fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const buf = Buffer.alloc(Math.min(bytes, size));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    fs.closeSync(fd);
    return buf.toString('utf8');
  } catch { return ''; }
}

// Reads the harvester's own log: discovery lines "[66/1820 queries] +484 new, 4457 leads, 1346 pure | credits 3240/100000"
// and email-crawl lines "contacts: 120/4000 | credits 2400".
export function readProgress(outDir) {
  const text = tailOf(path.join(outDir, 'run.log'));
  const lines = text.split(/\r?\n/);
  let disc = null, contacts = null, crawl = false, finished = false, error = '';
  for (const l of lines) {
    let m = l.match(/^\[(\d+)\/(\d+) queries\] \+\d+ new, (\d+) leads, (\d+) pure \| credits (\d+)\//);
    if (m) { disc = { done: +m[1], total: +m[2], leads: +m[3], pure: +m[4], spent: +m[5] }; continue; }
    m = l.match(/^Resuming: (\d+) leads, (\d+) pure, (\d+) queries done, (\d+) queries left/);
    if (m && !disc) disc = { done: +m[3], total: +m[3] + +m[4], leads: +m[1], pure: +m[2], spent: 0 };
    m = l.match(/contacts: (\d+)\/(\d+) \| credits (\d+)/);
    if (m) contacts = { spent: +m[3] };
    if (/^Email crawl for/.test(l)) crawl = true;
    if (/^Credits this run:/.test(l)) finished = true;
    if (/Traceback|^STOPPED: .*(rejected|out of credits)|Set SCRAPIER_API_KEY/.test(l)) error = l.slice(0, 200);
  }
  const final = text.match(/Credits this run: discovery\+audit (\d+)(?:, contacts (\d+))?/);
  const spent = final ? +final[1] + +(final[2] || 0) : (disc?.spent || 0) + (contacts?.spent || 0);
  return { disc, spent, crawl, finished, error };
}

// One pass over every running job. Called every few seconds.
export async function monitorOnce(logger) {
  const jobs = await rawPrisma.harvestJob.findMany({ where: { status: 'RUNNING' } });
  for (const job of jobs) {
    if (!fs.existsSync(outDirOf(job.market))) continue; // belongs to another backend with a different harvester folder (e.g. a test run)
    try {
      const p = readProgress(outDirOf(job.market));
      const up = alive(job.pid);
      const data = { spent: Math.max(job.spent, p.spent), phase: p.crawl ? 'emails' : 'discovery' };
      if (p.disc) Object.assign(data, { queriesDone: p.disc.done, queriesTotal: p.disc.total, leads: p.disc.leads, pure: p.disc.pure });
      if (!up) {
        const wanted = stopRequested.has(job.id);
        data.status = p.finished ? 'DONE' : wanted ? 'STOPPED' : 'FAILED';
        data.finishedAt = new Date();
        data.pid = null;
        if (data.status === 'FAILED') data.error = p.error || 'The harvester ended unexpectedly. See run.log in its output folder.';
        stopRequested.delete(job.id);
      }
      await rawPrisma.harvestJob.update({ where: { id: job.id }, data });
      await withWorkspace(job.workspaceId, async () => {
        await ledger(job.id, job.userId, job.market);
        // Leads reach the workspace while the harvest runs, not only at the end: whenever the harvester has rewritten
        // pure_leads.csv since the last import, bring the new ones in (duplicates are skipped), so the dashboard map and Leads page fill live.
        if (job.autoImport && !importing.has(job.id) && newerThanImport(job)) {
          importing.add(job.id);
          await importJob(job.id).catch((e) => logger?.error(e)).finally(() => importing.delete(job.id));
        }
      });
    } catch (e) { logger?.error(e); }
  }
}

// Credits the harvester used go into the same usage ledger as every other call, so Usage and the daily limits see them.
async function ledger(jobId, userId, market) {
  const j = await rawPrisma.harvestJob.findUnique({ where: { id: jobId } });
  const delta = j.spent - j.loggedSpent;
  if (delta <= 0) return;
  await prisma.apiCall.create({ data: { userId, module: 'leads', endpoint: `harvest-${market}`, cacheKey: `harvest:${jobId}:${j.spent}`, credits: delta, ok: true, cached: false, statusText: 'harvest' } });
  await rawPrisma.harvestJob.update({ where: { id: jobId }, data: { loggedSpent: j.spent } });
}

// Puts the harvest's pure_leads.csv into the workspace as a collection, tagged with the market. Safe to repeat: duplicates are skipped.
function newerThanImport(job) {
  try { return fs.statSync(path.join(outDirOf(job.market), 'pure_leads.csv')).mtimeMs > (job.importedAt ? +job.importedAt : 0); } catch { return false; }
}

export async function importJob(jobId) {
  const job = await rawPrisma.harvestJob.findUnique({ where: { id: jobId } });
  if (!job) throw new Error('Harvest not found');
  const file = path.join(outDirOf(job.market), 'pure_leads.csv');
  if (!fs.existsSync(file)) throw Object.assign(new Error('This harvest has not written any leads yet. The file appears after the first few chunks.'), { statusCode: 409 });
  const text = fs.readFileSync(file, 'utf8');
  // The map pins leads by the place they were searched for.
  const location = readCustom(job.market)?.location || (await listMarkets().catch(() => [])).find((m) => m.id === job.market)?.location || '';
  const name = `${job.label} harvest`;
  const res = await withWorkspace(job.workspaceId, async () => {
    const existing = await prisma.collection.findFirst({ where: { name } });
    return importLeadsCsv(text, job.userId, { filename: `${job.market}-pure_leads.csv`, tag: job.tag, location, ...(existing ? { collectionId: existing.id } : { collectionName: name }) });
  });
  const prev = job.imported || {};
  await rawPrisma.harvestJob.update({ where: { id: jobId }, data: { importedAt: new Date(), imported: { ...res, imported: (prev.imported || 0) + res.imported } } });
  return res;
}

export function startMonitor(logger) {
  const t = setInterval(() => monitorOnce(logger), 3000);
  t.unref();
  return () => clearInterval(t);
}
