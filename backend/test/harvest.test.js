// The Harvest page's backend, run against a fake harvest.py so no credits are spent.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-harvest-'));
fs.writeFileSync(path.join(dir, 'harvest.py'), `
import sys, json, time, os
a = sys.argv
if "--list-markets" in a:
    print(json.dumps([{"id":"zz-a","label":"ZZ Alpha","queries":10,"allCategories":False},{"id":"zz-b","label":"ZZ Beta","queries":20,"allCategories":False},{"id":"zz-slow","label":"ZZ Slow","queries":30,"allCategories":False},{"id":"australia","label":"Australia","queries":9,"allCategories":False},{"id":"australia-nsw","label":"NSW","queries":3,"allCategories":False}])); sys.exit()
m = a[a.index("--market")+1]; out = a[a.index("--out")+1]
assert os.environ.get("SCRAPIER_API_KEY")
if m == "custom": assert "--location" in a and "--keywords" in a and "--areas" in a
os.makedirs(out, exist_ok=True)
print("[3/10 queries] +2 new, 2 leads, 2 pure | credits 60/500", flush=True)
if m == "zz-slow": time.sleep(60)
time.sleep(0.5)
open(os.path.join(out, "pure_leads.csv"), "w", encoding="utf-8").write("name,website,phone,address,category,score,reasons,audited\\n" + "\\n".join(f"{m} Biz {i},,+1 555 {ord(m[-1])} 00{i},1 Main St {i},Shop,70,no website,n/a" for i in range(2)) + "\\n")
print("[10/10 queries] +2 new, 4 leads, 4 pure | credits 120/500", flush=True)
print("Credits this run: discovery+audit 120", flush=True)
`);
process.env.HARVEST_DIR = dir;
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { buildApp } = await import('../src/app.js');
const { prisma, rawPrisma, withWorkspace } = await import('../src/db.js');
const { monitorOnce } = await import('../src/lib/harvest.js');

const T = `hv${Date.now()}`;
const PW = 'Correct-Horse-1';
let app, ws, admin, cookie;
const call = (method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (pred, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { await monitorOnce(); const jobs = (await call('GET', '/api/harvest/jobs')).json().jobs; if (pred(jobs)) return jobs; await sleep(400); } throw new Error('timed out: ' + fs.readdirSync(dir).map((d) => d + ':' + (fs.existsSync(path.join(dir, d, 'run.log')) ? fs.readFileSync(path.join(dir, d, 'run.log'), 'utf8').replace(/\n/g, '/') : '')).join(' ; ') + ' ' + JSON.stringify((await call('GET', '/api/harvest/jobs')).json().jobs.map((j) => [j.market, j.status, j.error, j.spent, !!j.importedAt]))); };

test.before(async () => {
  app = await buildApp({ logger: false });
  ws = await rawPrisma.workspace.create({ data: { name: `${T} ws` } });
  admin = await rawPrisma.user.create({ data: { email: `${T}@test.local`, name: 'Ad', passwordHash: await bcrypt.hash(PW, 4), role: 'ADMIN', activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
  cookie = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: admin.email, password: PW } })).headers['set-cookie'].split(';')[0];
});
test.after(async () => {
  for (const j of await rawPrisma.harvestJob.findMany({ where: { workspaceId: ws.id, status: 'RUNNING' } })) await call('POST', `/api/harvest/jobs/${j.id}/stop`);
  await sleep(500);
  await rawPrisma.apiCall.deleteMany({ where: { userId: admin.id } });
  await rawPrisma.workspace.deleteMany({ where: { id: ws.id } });
  await rawPrisma.user.deleteMany({ where: { id: admin.id } });
  fs.rmSync(dir, { recursive: true, force: true });
  await app.close();
  await rawPrisma.$disconnect();
});

test('regions are listed, and bad combinations are refused', async () => {
  const m = (await call('GET', '/api/harvest/markets')).json();
  assert.deepEqual(m.markets.map((x) => x.id), ['zz-a', 'zz-b', 'zz-slow', 'australia', 'australia-nsw']);
  const run = (runs, extra = {}) => call('POST', '/api/harvest/jobs', { runs, ...extra });
  assert.equal((await run([{ market: 'nope', budget: 500 }])).statusCode, 400);
  assert.equal((await run([{ market: 'zz-a', budget: 500 }, { market: 'zz-a', budget: 500 }])).statusCode, 400, 'same region twice');
  assert.equal((await run([{ market: 'australia', budget: 500 }, { market: 'australia-nsw', budget: 500 }])).statusCode, 400, 'all of Australia and a state overlap');
  assert.equal((await run([{ market: 'zz-a', budget: 500 }, { market: 'zz-b', budget: 500 }], { totalCap: 900 })).statusCode, 400, 'total cap');
});

test('several regions start at once, finish, are counted in the usage ledger and imported as tagged collections', async () => {
  const r = await call('POST', '/api/harvest/jobs', { runs: [{ market: 'zz-a', budget: 500 }, { market: 'zz-b', budget: 500 }], totalCap: 1000 });
  assert.equal(r.statusCode, 202);
  assert.equal(r.json().jobs.length, 2);
  assert.ok(r.json().jobs.every((j) => j.status === 'RUNNING' && j.pid));
  assert.equal((await call('POST', '/api/harvest/jobs', { runs: [{ market: 'zz-a', budget: 500 }] })).statusCode, 409, 'a running region cannot be started twice');
  const jobs = await waitFor((js) => js.filter((j) => ['zz-a', 'zz-b'].includes(j.market)).every((j) => j.status === 'DONE' && j.importedAt));
  const a = jobs.find((j) => j.market === 'zz-a');
  assert.deepEqual([a.spent, a.queriesDone, a.queriesTotal, a.pure], [120, 10, 10, 4]);
  assert.equal(a.imported.imported, 2);
  assert.equal((await call('GET', '/api/leads?tag=harvest-zz-a')).json().total, 2);
  assert.equal((await call('GET', '/api/leads?tag=harvest-zz-b')).json().total, 2);
  const cols = (await call('GET', '/api/collections')).json().collections.map((c) => c.name).sort();
  assert.deepEqual(cols, ['ZZ Alpha harvest', 'ZZ Beta harvest']);
  const ledger = await rawPrisma.apiCall.aggregate({ where: { userId: admin.id, endpoint: { startsWith: 'harvest-' } }, _sum: { credits: true } });
  assert.equal(ledger._sum.credits, 240);
  assert.equal((await call('POST', `/api/harvest/jobs/${a.id}/import`)).json().imported, 0, 'importing again adds nothing');
});

test('any place can be harvested with your own business types and areas, and the last search pre-fills the form', async () => {
  await prisma.search.create({ data: { name: 'dental chicago', query: 'dental chicago', location: 'chicago, United States', maxResults: 10, budget: 100, status: 'DONE', userId: admin.id, workspaceId: ws.id } });
  const sg = (await call('GET', '/api/harvest/suggest')).json();
  assert.ok(Array.isArray(sg.presets) && Array.isArray(sg.recent));
  assert.equal(sg.recent[0].keyword, 'dental');
  assert.equal(sg.recent[0].location, 'chicago, United States');
  const custom = { location: 'Chicago,Illinois', keywords: ['dentist', ' dentist ', 'dental clinic'], areas: ['Chicago, IL', 'Evanston, IL', ''] };
  assert.equal((await call('POST', '/api/harvest/jobs', { runs: [{ market: 'zz-a', custom, budget: 500 }] })).statusCode, 400, 'both a region and a place');
  assert.equal((await call('POST', '/api/harvest/jobs', { runs: [{ custom: { ...custom, keywords: [] }, budget: 500 }] })).statusCode, 400, 'no business types');
  const r = await call('POST', '/api/harvest/jobs', { runs: [{ custom, budget: 500 }] });
  assert.equal(r.statusCode, 202);
  const j = r.json().jobs[0];
  assert.match(j.market, /^custom-dentist-chicago-illinois-[0-9a-f]{6}$/);
  assert.equal(j.queriesTotal, 4, '2 business types x 2 areas');
  assert.equal(j.tag, 'dentist-chicago');
  const jobs = await waitFor((js) => js.find((x) => x.id === j.id).status === 'DONE' && js.find((x) => x.id === j.id).importedAt);
  assert.deepEqual(jobs.find((x) => x.id === j.id).custom.keywords, ['dentist', 'dental clinic']);
  assert.equal((await call('GET', '/api/leads?tag=dentist-chicago')).json().total, 2);
});

test('a running harvest can be stopped', async () => {
  const r = await call('POST', '/api/harvest/jobs', { runs: [{ market: 'zz-slow', budget: 500 }], autoImport: false });
  const id = r.json().jobs[0].id;
  await sleep(800);
  assert.equal((await call('POST', `/api/harvest/jobs/${id}/stop`)).statusCode, 200);
  const jobs = await waitFor((js) => js.find((j) => j.id === id).status !== 'RUNNING');
  assert.equal(jobs.find((j) => j.id === id).status, 'STOPPED');
  assert.equal((await call('POST', `/api/harvest/jobs/${id}/stop`)).statusCode, 409);
});

test('analysts cannot start a harvest', async () => {
  const an = await rawPrisma.user.create({ data: { email: `${T}an@test.local`, name: 'An', passwordHash: await bcrypt.hash(PW, 4), role: 'ANALYST', activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
  const c = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: an.email, password: PW } })).headers['set-cookie'].split(';')[0];
  assert.equal((await app.inject({ method: 'POST', url: '/api/harvest/jobs', headers: { cookie: c }, payload: { runs: [{ market: 'zz-a', budget: 500 }] } })).statusCode, 403);
  await rawPrisma.user.delete({ where: { id: an.id } });
});

test('first-run setup creates the first admin once, then refuses', async () => {
  // This database already has users, so setup must be closed.
  assert.equal((await app.inject({ method: 'GET', url: '/api/setup/status' })).json().needsSetup, false);
  const r = await app.inject({ method: 'POST', url: '/api/setup', payload: { name: 'X', email: 'x@test.local', password: 'Correct-Horse-1' } });
  assert.equal(r.statusCode, 409);
});
