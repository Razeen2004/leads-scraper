// CSV import: parsing, harvest columns, duplicates, collections, roles.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { buildApp } = await import('../src/app.js');
const { prisma, rawPrisma, withWorkspace } = await import('../src/db.js');
const { parseCsv, readLeadCsv } = await import('../src/lib/csv.js');
const { scoreLead } = await import('../src/lib/leads.js');

const TAG = `i${Date.now()}`;
const PW = 'Correct-Horse-1';
let app, ws, analyst, viewer;
const login = async (email) => (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: PW } })).headers['set-cookie'].split(';')[0];
const send = (cookie, csv, qs = '') => app.inject({ method: 'POST', url: `/api/import/leads?filename=t.csv${qs}`, headers: { cookie, 'content-type': 'text/csv' }, payload: csv });

const HARVEST = [
  'lead_type,name,category,segment,tier,opportunity_score,reasons,domain,website,final_url,email,phone,address,rating,reviews,audited',
  `no website,"${TAG} Alpha, LLC",Clinic,business,A,100,No website listed,,,,,+974 4000 0001,"Doha, Qatar",4.5,30,n/a`,
  `weak website,${TAG} Beta,Law firm,business,B,60,Not on HTTPS; Thin content (<250 words),beta${TAG}.example,https://beta${TAG}.example,,,+974 4000 0002,Doha,3.8,12,yes`,
  `weak website,"${TAG} Gamma ""the best""",Store,business,B,20,,gamma${TAG}.example,gamma${TAG}.example,,info@g.example;x@y.z,+974 4000 0003,Lusail,,,yes`,
  `no website,,Nameless,business,A,100,,,,,,,,,,n/a`,
].join('\r\n');

test.before(async () => {
  app = await buildApp({ logger: false });
  const hash = await bcrypt.hash(PW, 4);
  ws = await rawPrisma.workspace.create({ data: { name: `${TAG} ws` } });
  analyst = await rawPrisma.user.create({ data: { email: `${TAG}a@test.local`, name: 'An', passwordHash: hash, role: 'ANALYST', activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
  viewer = await rawPrisma.user.create({ data: { email: `${TAG}v@test.local`, name: 'Vi', passwordHash: hash, role: 'VIEWER', activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
});
test.after(async () => {
  await rawPrisma.workspace.delete({ where: { id: ws.id } });
  await rawPrisma.user.deleteMany({ where: { id: { in: [analyst.id, viewer.id] } } });
  await app.close();
  await rawPrisma.$disconnect();
});

test('the CSV reader handles quotes, commas, line breaks, a BOM and header aliases', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","he said ""hi"""\r\n"two\nlines",z\n'), [['a', 'b'], ['x, y', 'he said "hi"'], ['two\nlines', 'z']]);
  const r = readLeadCsv('Business Name,URL,Telephone,Opportunity Score\nAcme,acme.com,555 1,80');
  assert.deepEqual(r.fields.sort(), ['name', 'phone', 'score', 'website'].sort());
  assert.equal(r.rows[0].name, 'Acme');
});

test('importing a harvest file creates scored leads in a new collection; a second import adds nothing', async () => {
  const c = await login(`${TAG}a@test.local`);
  const first = await send(c, HARVEST, `&collectionName=${TAG}%20list`);
  assert.equal(first.statusCode, 201, first.body);
  const b = first.json();
  assert.equal(b.imported, 3);
  assert.equal(b.skipped, 1, 'the row without a name is skipped');
  assert.equal(b.addedToCollection, 3);

  const leads = await withWorkspace(ws.id, () => prisma.lead.findMany({ orderBy: { name: 'asc' } }));
  assert.equal(leads.length, 3);
  const alpha = leads.find((l) => l.name.includes('Alpha'));
  assert.equal(alpha.workspaceId, ws.id);
  assert.equal(alpha.website, '');
  assert.ok(alpha.score >= 50, 'no website earns the full website weight');
  const beta = leads.find((l) => l.name.includes('Beta'));
  assert.equal(beta.audit.health, 40, '100 - opportunity score 60');
  assert.deepEqual(beta.audit.failed, ['Not on HTTPS', 'Thin content (<250 words)']);
  assert.equal(scoreLead(beta, beta.audit).score, beta.score, 'Re-score would give the same number');
  const gamma = leads.find((l) => l.name.includes('Gamma'));
  assert.equal(gamma.email, 'info@g.example');
  assert.equal(gamma.website, `https://gamma${TAG}.example`);

  const again = (await send(c, HARVEST, `&collectionId=${b.collection.id}`)).json();
  assert.equal(again.imported, 0);
  assert.equal(again.duplicates, 3);
  assert.equal(again.addedToCollection, 0, 'they were already in the collection');
  assert.equal((await withWorkspace(ws.id, () => prisma.lead.count())), 3);
});

test('minScore and bad input', async () => {
  const c = await login(`${TAG}a@test.local`), v = await login(`${TAG}v@test.local`);
  assert.equal((await send(v, HARVEST)).statusCode, 403, 'viewers cannot import');
  assert.equal((await send(c, 'phone,email\n1,a@b.c')).statusCode, 400, 'no name column');
  assert.equal((await send(c, '')).statusCode, 400);
  const row = (n, s) => `name,opportunity_score\n${n},${s}`;
  const low = (await send(c, row(`${TAG} low`, 10), '&minScore=50')).json();
  assert.deepEqual([low.imported, low.skipped], [0, 1]);
});

test('a collection is read a page at a time, best leads first, and exports whole', async () => {
  const c = await login(`${TAG}a@test.local`);
  const csv = ['name,website,phone,opportunity_score,reasons,audited', ...Array.from({ length: 5 }, (_, i) => `${TAG} P${i},p${i}${TAG}.example,+1 555 000${i},${i * 20},Not on HTTPS,yes`)].join('\n');
  const made = (await send(c, csv, `&collectionName=${TAG}%20pages`)).json();
  assert.equal(made.imported, 5);
  const id = made.collection.id;
  const page1 = (await app.inject({ method: 'GET', url: `/api/collections/${id}/leads?limit=2`, headers: { cookie: c } })).json();
  assert.equal(page1.leads.length, 2);
  assert.equal(page1.total, 5);
  assert.equal(page1.unaudited, 0, 'the harvest rows arrive with an audit');
  const page3 = (await app.inject({ method: 'GET', url: `/api/collections/${id}/leads?limit=2&offset=4`, headers: { cookie: c } })).json();
  assert.equal(page3.leads.length, 1);
  assert.ok(page1.leads[0].score >= page1.leads[1].score && page1.leads[1].score >= page3.leads[0].score, 'sorted by score, highest first');
  const exp = await app.inject({ method: 'GET', url: `/api/collections/${id}/export.csv`, headers: { cookie: c } });
  assert.match(exp.headers['content-type'], /text\/csv/);
  assert.equal(exp.body.trim().split('\r\n').length, 6, 'header plus five leads');
  assert.equal((await app.inject({ method: 'GET', url: '/api/collections/nope/leads', headers: { cookie: c } })).statusCode, 404);
});
