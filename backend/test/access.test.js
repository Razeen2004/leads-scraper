// Access rules over HTTP (app.inject, no network): viewers are read-only, deactivated users lose access at once,
// repeated wrong passwords are throttled.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { buildApp } = await import('../src/app.js');
const { prisma } = await import('../src/db.js');

const TAG = `a${Date.now()}`;
const PW = 'Correct-Horse-1';
let app, viewer, analyst, lead;
const cookieOf = async (email, password = PW) => {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  return { status: r.statusCode, cookie: (r.headers['set-cookie'] || '').split(';')[0] };
};

test.before(async () => {
  app = await buildApp({ logger: false });
  const hash = await bcrypt.hash(PW, 4);
  viewer = await prisma.user.create({ data: { email: `${TAG}v@test.local`, name: 'T', passwordHash: hash, role: 'VIEWER' } });
  analyst = await prisma.user.create({ data: { email: `${TAG}a@test.local`, name: 'T', passwordHash: hash, role: 'ANALYST' } });
  const search = await prisma.search.create({ data: { userId: analyst.id, name: 't', query: 'q', location: 'l', maxResults: 0, budget: 0, status: 'DONE' } });
  lead = await prisma.lead.create({ data: { searchId: search.id, placeId: TAG, name: 'Lead', domain: '', score: 1 } });
});
test.after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [viewer.id, analyst.id] } } }).catch(async () => {
    await prisma.activityLog.deleteMany({ where: { userId: { in: [viewer.id, analyst.id] } } });
    await prisma.search.deleteMany({ where: { userId: analyst.id } });
    await prisma.user.deleteMany({ where: { id: { in: [viewer.id, analyst.id] } } });
  });
  await app.close();
  await prisma.$disconnect();
});

test('a viewer can read leads but not change them; an analyst can', async () => {
  const v = (await cookieOf(`${TAG}v@test.local`)).cookie, a = (await cookieOf(`${TAG}a@test.local`)).cookie;
  assert.equal((await app.inject({ method: 'GET', url: `/api/leads/${lead.id}`, headers: { cookie: v } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'PATCH', url: `/api/leads/${lead.id}`, headers: { cookie: v }, payload: { status: 'QUALIFIED' } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'POST', url: `/api/leads/${lead.id}/notes`, headers: { cookie: v }, payload: { body: 'x' } })).statusCode, 403);
  assert.equal((await app.inject({ method: 'PATCH', url: `/api/leads/${lead.id}`, headers: { cookie: a }, payload: { status: 'QUALIFIED' } })).statusCode, 200);
});

test('saving a company as a lead works once, and not for viewers', async () => {
  const v = (await cookieOf(`${TAG}v@test.local`)).cookie, a = (await cookieOf(`${TAG}a@test.local`)).cookie;
  const body = { source: 'advertisers', company: `${TAG} Co`, website: `${TAG}.test` };
  assert.equal((await app.inject({ method: 'POST', url: '/api/leads/from-company', headers: { cookie: v }, payload: body })).statusCode, 403);
  const first = (await app.inject({ method: 'POST', url: '/api/leads/from-company', headers: { cookie: a }, payload: body })).json();
  assert.equal(first.added, true);
  assert.equal((await app.inject({ method: 'POST', url: '/api/leads/from-company', headers: { cookie: a }, payload: body })).json().added, false);
});

test('deactivating a user cuts off their existing session within seconds', async () => {
  const a = (await cookieOf(`${TAG}a@test.local`)).cookie;
  assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: a } })).statusCode, 200);
  await prisma.user.update({ where: { id: analyst.id }, data: { active: false } });
  app.forgetUser(analyst.id); // what the admin route does; without it the 10 s cache applies
  assert.equal((await app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: a } })).statusCode, 401);
  await prisma.user.update({ where: { id: analyst.id }, data: { active: true } });
});

test('repeated wrong passwords are throttled', async () => {
  const email = `${TAG}v@test.local`;
  for (let i = 0; i < 8; i++) assert.equal((await cookieOf(email, 'wrong')).status, 401);
  assert.equal((await cookieOf(email, 'wrong')).status, 429);
  assert.equal((await cookieOf(email)).status, 429, 'even the right password is refused while locked');
});
