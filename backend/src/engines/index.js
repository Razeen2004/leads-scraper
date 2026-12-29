import { prisma } from '../db.js';
import { scrapierCall, BudgetExceeded, ApiFatal } from '../scrapier/client.js';
import * as ads from './ads.js';
import * as seo from './seo.js';
import * as jobs from './jobs.js';
import * as sales from './sales.js';

export const ENGINES = {
  ads: { label: 'Advertising intelligence', ...ads },
  seo: { label: 'SEO and GEO', ...seo },
  jobs: { label: 'Job opportunities', ...jobs },
  sales: { label: 'Sales intelligence', ...sales },
};

class SourceFailed extends Error {}
export const isEngine = (id) => Object.hasOwn(ENGINES, id);

// Runs one engine in the background. The run's budget is a hard cap: any call that would pass it is refused
// before it is made. A failed source is recorded and skipped (failed calls are free); a budget stop ends the run.
export async function executeRun(runId) {
  const run = await prisma.engineRun.findUnique({ where: { id: runId } });
  if (!run) return;
  const eng = ENGINES[run.engine];
  await prisma.engineRun.update({ where: { id: runId }, data: { status: 'RUNNING', startedAt: new Date() } });
  const errors = [];
  let status = 'DONE';
  let note = null;
  let summary = {};
  const ctx = {
    // One Scrapier call. Returns the response, or null when that source failed.
    // required: true means the run cannot produce anything useful without this call, so a failure ends the run.
    step: async (ep, value, { extra, label, required = false } = {}) => {
      let r = null;
      try { r = await scrapierCall(ep, value, { userId: run.userId, run, extra }); }
      catch (e) { if (!(e instanceof ApiFatal)) throw e; errors.push({ step: label || ep, error: e.message }); }
      if (!r) {
        if (!errors.some((x) => x.step === (label || ep))) errors.push({ step: label || ep, error: 'The source did not respond. No credits were charged.' });
        if (required) throw new SourceFailed(`${label || ep} failed. No credits were charged.`);
      }
      return r;
    },
    save: (kind, key, score, data) => prisma.engineRecord.create({ data: { runId, kind, key: String(key).slice(0, 300), score, data } }),
  };
  try {
    summary = await eng.run(eng.input.parse(run.input), ctx);
  } catch (e) {
    if (e instanceof BudgetExceeded) note = `Stopped: ${e.message}`;
    else if (e instanceof SourceFailed) { status = 'FAILED'; note = e.message; }
    else { status = 'FAILED'; note = `Unexpected error: ${e.message}`; }
  } finally {
    if (errors.length) summary = { ...summary, errors };
    const fresh = await prisma.engineRun.findUnique({ where: { id: runId }, select: { spent: true } });
    await prisma.engineRun.update({ where: { id: runId }, data: { status, note, summary, finishedAt: new Date() } });
    await prisma.activityLog.create({ data: { userId: run.userId, action: `engine.${run.engine}.${status.toLowerCase()}`, target: runId, meta: { spent: fresh?.spent ?? 0, note } } });
  }
}

export async function failStaleRuns() {
  await prisma.engineRun.updateMany({ where: { status: { in: ['RUNNING', 'QUEUED'] } }, data: { status: 'FAILED', note: 'Server restarted while this run was in progress', finishedAt: new Date() } });
}
