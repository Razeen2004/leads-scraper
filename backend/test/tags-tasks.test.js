// Tags, the new task types, pipelines, run-now and the dashboard-stored API key.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { buildApp } = await import('../src/app.js');
const { prisma, rawPrisma, withWorkspace } = await import('../src/db.js');
const secrets = await import('../src/lib/secrets.js');

const T = `tt${Date.now()}`;
const PW = 'Correct-Horse-1';
let app, ws, admin, cookie;
const call = (method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sched = { freq: 'DAILY', days: [1], time: '09:00' };

test.before(async () => {
  app = await buildApp({ logger: false });
  ws = await rawPrisma.workspace.create({ data: { name: `${T} ws` } });
  admin = await rawPrisma.user.create({ data: { email: `${T}@test.local`, name: 'Ad', passwordHash: await bcrypt.hash(PW, 4), role: 'ADMIN', activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
  cookie = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: admin.email, password: PW } })).headers['set-cookie'].split(';')[0];
  await withWorkspace(ws.id, async () => {
    const s = await prisma.search.create({ data: { userId: admin.id, name: 's', query: 'q', location: 'l', maxResults: 0, budget: 0, status: 'DONE', tag: 'chicago-dental' } });
    await prisma.lead.createMany({ data: [
      { searchId: s.id, placeId: `${T}1`, name: 'A Dental', score: 80, tags: ['chicago-dental'] },
      { searchId: s.id, placeId: `${T}2`, name: 'B Dental', score: 60, tags: ['chicago-dental', 'vip'] },
      { searchId: s.id, placeId: `${T}3`, name: 'C Plumbing', score: 40, tags: [] },
    ] });
  });
});
test.after(async () => {
  await rawPrisma.workspace.deleteMany({ where: { id: ws.id } });
  await rawPrisma.user.deleteMany({ where: { id: admin.id } });
  await secrets.saveScrapierKey(null);
  await app.close();
  await rawPrisma.$disconnect();
});

test('leads can be filtered by tag and the tag list counts them', async () => {
  assert.equal((await call('GET', '/api/leads?tag=chicago-dental')).json().total, 2);
  assert.equal((await call('GET', '/api/leads?tag=vip')).json().total, 1);
  assert.equal((await call('GET', '/api/leads')).json().total, 3);
  const tags = (await call('GET', '/api/tags')).json().tags;
  assert.deepEqual(tags.map((t) => [t.tag, t.leads]), [['chicago-dental', 2], ['vip', 1]]);
});

test('every task type validates, the cap is 10,000 and pipeline rules are enforced', async () => {
  const mk = (type, config, extra = {}) => call('POST', '/api/tasks', { name: `${T} ${type}`, type, config, budget: 500, sched, ...extra });
  assert.equal((await mk('LEAD', { query: 'dental', location: 'Chicago, United States', maxResults: 10000, tag: 'Chicago Dental!' })).statusCode, 201);
  assert.equal((await mk('LEAD', { query: 'dental', location: 'Chicago', maxResults: 10001 })).statusCode, 400);
  for (const t of ['AUDIT', 'SEO', 'GEO', 'JOBS', 'SALES', 'ADS']) assert.equal((await mk(t, { limit: 10000, tag: 'chicago-dental' })).statusCode, 201, t);
  assert.equal((await mk('SEO', { limit: 10001 })).statusCode, 400);
  const pl = (config) => mk('PIPELINE', config);
  assert.equal((await pl({ limit: 5, steps: [{ type: 'AUDIT' }, { type: 'LEAD' }] })).statusCode, 400, 'lead step must come first');
  assert.equal((await pl({ limit: 5, steps: [{ type: 'LEAD' }, { type: 'AUDIT' }] })).statusCode, 400, 'lead step needs query/place/count');
  const ok = await pl({ limit: 5, query: 'dental', location: 'Chicago', maxResults: 40, steps: [{ type: 'LEAD' }, { type: 'AUDIT' }, { type: 'SEO' }] });
  assert.equal(ok.statusCode, 201);
  assert.equal(ok.json().task.config.tag, `${T}-pipeline`.toLowerCase(), 'a pipeline tags its leads with its own name when none is given');
  const stored = (await call('GET', '/api/tasks')).json().tasks.find((t) => t.config.maxResults === 10000);
  assert.equal(stored.config.tag, 'chicago-dental', 'tags are cleaned');
});

test('run now starts the task immediately and reports live numbers; a tag with no leads finishes cleanly', async () => {
  const r = await call('POST', '/api/tasks', { name: `${T} now`, type: 'SEO', config: { limit: 5, tag: 'nothing-here' }, budget: 100, sched: { freq: 'NOW', days: [1], time: '00:00' } });
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().started, true);
  assert.equal(r.json().task.nextRunAt, null, 'run-now tasks are not scheduled again');
  let run;
  for (let i = 0; i < 30 && !(run?.status === 'DONE'); i++) { await sleep(300); run = (await call('GET', `/api/tasks/${r.json().task.id}/log`)).json().run; }
  assert.equal(run.status, 'DONE');
  assert.ok(run.log.some((l) => /0 leads need/.test(l.m)));
});

test('a pipeline runs its steps in order and records each one', async () => {
  const r = await call('POST', '/api/tasks', { name: `${T} pipe`, type: 'PIPELINE', config: { limit: 5, tag: 'nothing-here', steps: [{ type: 'AUDIT' }, { type: 'GEO' }] }, budget: 100, sched, runNow: true });
  assert.equal(r.statusCode, 201);
  let run;
  for (let i = 0; i < 40 && !(run?.status === 'DONE' || run?.status === 'FAILED'); i++) { await sleep(300); run = (await call('GET', `/api/tasks/${r.json().task.id}/log`)).json().run; }
  assert.equal(run.status, 'DONE');
  const runs = (await call('GET', '/api/tasks/runs')).json().runs.find((x) => x.id === run.id);
  assert.deepEqual(runs.result.steps.map((s) => s.type), ['AUDIT', 'GEO']);
});

test('the API key saved in the dashboard is encrypted, preferred over the environment, and never returned', async () => {
  assert.equal((await call('GET', '/api/providers/key')).json().source, 'environment');
  await secrets.saveScrapierKey('sk-dashboard-secret-1234');
  assert.equal(await secrets.getScrapierKey(), 'sk-dashboard-secret-1234');
  const row = await rawPrisma.setting.findUnique({ where: { key: 'secrets' } });
  assert.ok(!JSON.stringify(row.value).includes('dashboard-secret'), 'not stored in plain text');
  const st = (await call('GET', '/api/providers/key')).json();
  assert.deepEqual([st.source, st.hint], ['dashboard', '••••1234']);
  assert.ok(!JSON.stringify(st).includes('dashboard-secret'));
  assert.equal((await call('DELETE', '/api/providers/key')).json().source, 'environment');
  assert.equal(await secrets.getScrapierKey(), process.env.SCRAPIER_API_KEY);
  assert.equal((await call('PUT', '/api/providers/key', { key: 'short' })).statusCode, 400);
});
