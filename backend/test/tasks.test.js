// Scheduler tests: schedule maths, and a task run against a fake Scrapier (global fetch replaced; no credits spent).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { Prisma } = await import('@prisma/client');
const { prisma } = await import('../src/db.js');
const { nextRun } = await import('../src/lib/schedule.js');
const { runTask } = await import('../src/lib/tasks.js');

test('nextRun finds the next daily, weekly, monthly and one-off time', () => {
  const from = new Date(2026, 11, 22, 10, 0); // Tue 22 Dec 2026 10:00 local
  assert.deepEqual(nextRun({ freq: 'DAILY', time: '09:00' }, from), new Date(2026, 11, 23, 9, 0));
  assert.deepEqual(nextRun({ freq: 'DAILY', time: '14:30' }, from), new Date(2026, 11, 22, 14, 30));
  assert.deepEqual(nextRun({ freq: 'WEEKLY', days: [1], time: '02:00' }, from), new Date(2026, 11, 28, 2, 0)); // next Monday
  assert.deepEqual(nextRun({ freq: 'WEEKLY', days: [1, 2, 3, 4, 5], time: '02:00' }, from), new Date(2026, 11, 23, 2, 0));
  assert.deepEqual(nextRun({ freq: 'MONTHLY', time: '06:00' }, from), new Date(2027, 0, 1, 6, 0));
  assert.deepEqual(nextRun({ freq: 'ONCE', time: '09:00' }, from), new Date(2026, 11, 23, 9, 0));
});

const TAG = `k${Date.now()}`;
const realFetch = globalThis.fetch;
let user, search, task;
test.before(async () => {
  globalThis.fetch = async (url) => {
    if (!String(url).includes('/seo-audit-tool/')) throw new Error('unexpected endpoint');
    return { ok: true, status: 200, json: async () => ({ success: true, data: { pages: [{ url: 'https://x.test/', is_loaded: true, is_viewport: false, is_title: true, is_title_enough_long: true }] } }) };
  };
  user = await prisma.user.create({ data: { email: `${TAG}@test.local`, name: 'T', passwordHash: 'x', role: 'MANAGER' } });
  search = await prisma.search.create({ data: { userId: user.id, name: 't', query: 'q', location: 'l', maxResults: 0, budget: 0, status: 'DONE' } });
  await prisma.lead.createMany({ data: [1, 2, 3].map((i) => ({ searchId: search.id, placeId: `${TAG}-${i}`, name: `Lead ${i}`, website: `https://${TAG}-${i}.test`, domain: `${TAG}-${i}.test`, score: 1000 - i })) });
  task = await prisma.task.create({ data: { userId: user.id, name: 'audit test', type: 'AUDIT', config: { limit: 10 }, sched: { freq: 'DAILY', time: '03:00' }, budget: 20 } });
});
test.after(async () => {
  globalThis.fetch = realFetch;
  await prisma.task.deleteMany({ where: { userId: user.id } });
  await prisma.engineRun.deleteMany({ where: { userId: user.id } });
  await prisma.apiCall.deleteMany({ where: { userId: user.id } });
  await prisma.activityLog.deleteMany({ where: { userId: user.id } });
  await prisma.apiCache.deleteMany({ where: { endpoint: 'seo-audit-tool', response: { path: ['data', 'pages', '0', 'url'], equals: 'https://x.test/' } } });
  await prisma.search.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
});

test('an audit task stops at its budget and logs what it did', async () => {
  await runTask(task.id, { manual: true });
  const run = await prisma.taskRun.findFirst({ where: { taskId: task.id } });
  assert.equal(run.status, 'DONE');
  assert.equal(run.spent, 20, 'budget of 20 allows exactly two 10-credit audits');
  assert.equal(run.result.audited, 2);
  assert.ok(run.log.some((l) => /Stopped/.test(l.m)));
  const audited = await prisma.lead.count({ where: { searchId: search.id, NOT: { audit: { equals: Prisma.DbNull } } } });
  assert.equal(audited, 2);
  const t = await prisma.task.findUnique({ where: { id: task.id } });
  assert.ok(t.nextRunAt > new Date() && t.lastStatus === 'DONE');
});
