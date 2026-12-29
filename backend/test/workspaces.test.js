// Workspaces: data in one is invisible in another, switching is limited to workspaces you belong to, members are per workspace.
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { buildApp } = await import('../src/app.js');
const { prisma, rawPrisma, withWorkspace } = await import('../src/db.js');

const TAG = `w${Date.now()}`;
const PW = 'Correct-Horse-1';
let app, admin, analyst, wsA, wsB, leadA;
const login = async (email) => (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: PW } })).headers['set-cookie'].split(';')[0];
const call = (cookie, method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });

test.before(async () => {
  app = await buildApp({ logger: false });
  const hash = await bcrypt.hash(PW, 4);
  wsA = await rawPrisma.workspace.create({ data: { name: `${TAG} A` } });
  wsB = await rawPrisma.workspace.create({ data: { name: `${TAG} B` } });
  admin = await rawPrisma.user.create({ data: { email: `${TAG}ad@test.local`, name: 'Ad', passwordHash: hash, role: 'ADMIN', activeWorkspaceId: wsA.id, memberships: { create: { workspaceId: wsA.id } } } });
  analyst = await rawPrisma.user.create({ data: { email: `${TAG}an@test.local`, name: 'An', passwordHash: hash, role: 'ANALYST', activeWorkspaceId: wsA.id, memberships: { create: { workspaceId: wsA.id } } } });
  await withWorkspace(wsA.id, async () => {
    const s = await prisma.search.create({ data: { userId: admin.id, name: 's', query: 'q', location: 'l', maxResults: 0, budget: 0, status: 'DONE' } });
    leadA = await prisma.lead.create({ data: { searchId: s.id, placeId: TAG, name: `${TAG} lead`, score: 5 } });
    await prisma.collection.create({ data: { userId: admin.id, name: `${TAG} coll` } });
    await prisma.task.create({ data: { userId: admin.id, name: `${TAG} task`, type: 'AUDIT', config: { limit: 1 }, sched: { freq: 'DAILY', days: [1], time: '09:00' }, budget: 10 } });
  });
});
test.after(async () => {
  await rawPrisma.workspace.deleteMany({ where: { id: { in: [wsA.id, wsB.id] } } });
  await rawPrisma.user.deleteMany({ where: { id: { in: [admin.id, analyst.id] } } });
  await app.close();
  await rawPrisma.$disconnect();
});

test('records are stamped with and limited to the active workspace', async () => {
  const a = await login(`${TAG}ad@test.local`);
  assert.equal((await call(a, 'GET', '/api/leads')).json().total, 1);
  assert.equal((await call(a, 'GET', `/api/leads/${leadA.id}`)).statusCode, 200);
  assert.equal((await call(a, 'GET', '/api/collections')).json().collections.length, 1);
  assert.equal((await call(a, 'GET', '/api/tasks')).json().tasks.length, 1);

  assert.equal((await call(a, 'POST', '/api/workspaces/switch', { id: wsB.id })).statusCode, 200); // admins may enter any workspace
  assert.equal((await call(a, 'GET', '/api/leads')).json().total, 0);
  assert.equal((await call(a, 'GET', `/api/leads/${leadA.id}`)).statusCode, 404);
  assert.equal((await call(a, 'GET', '/api/collections')).json().collections.length, 0);
  assert.equal((await call(a, 'GET', '/api/tasks')).json().tasks.length, 0);
  assert.equal((await call(a, 'PATCH', `/api/leads/${leadA.id}`, { status: 'QUALIFIED' })).statusCode, 404);

  const made = await call(a, 'POST', '/api/collections', { name: 'only in B' });
  assert.equal(made.statusCode, 201);
  assert.equal(await rawPrisma.collection.count({ where: { name: 'only in B', workspaceId: wsB.id } }), 1, 'the new collection was stamped with B');
  await call(a, 'POST', '/api/workspaces/switch', { id: wsA.id });
  assert.equal((await call(a, 'GET', '/api/collections')).json().collections.length, 1, 'A still has just its own collection');
});

test('someone who is not a member cannot switch in', async () => {
  const n = await login(`${TAG}an@test.local`);
  assert.equal((await call(n, 'POST', '/api/workspaces/switch', { id: wsB.id })).statusCode, 404);
  assert.equal((await call(n, 'GET', '/api/workspaces')).json().workspaces.every((w) => w.id !== wsB.id), true);
  assert.equal((await call(n, 'POST', '/api/workspaces', { name: `${TAG} nope` })).statusCode, 403);
});

test('admins can add a member to a workspace; the team list follows the active workspace', async () => {
  const a = await login(`${TAG}ad@test.local`), n = await login(`${TAG}an@test.local`);
  await call(a, 'POST', '/api/workspaces/switch', { id: wsB.id });
  assert.deepEqual((await call(a, 'GET', '/api/users')).json().users.map((u) => u.id), [], 'nobody was added to B yet');
  assert.equal((await call(a, 'POST', `/api/workspaces/${wsB.id}/members`, { userId: analyst.id })).statusCode, 201);
  assert.deepEqual((await call(a, 'GET', '/api/users')).json().users.map((u) => u.id), [analyst.id]);
  assert.equal((await call(n, 'POST', '/api/workspaces/switch', { id: wsB.id })).statusCode, 200);
  assert.equal((await call(a, 'DELETE', `/api/workspaces/${wsB.id}/members/${analyst.id}`)).statusCode, 200);
  assert.equal((await call(n, 'GET', '/api/workspaces')).json().active, wsA.id, 'removed from B, falls back to A');
});

test('creating and renaming a workspace', async () => {
  const a = await login(`${TAG}ad@test.local`);
  const made = await call(a, 'POST', '/api/workspaces', { name: `${TAG} C` });
  assert.equal(made.statusCode, 201);
  const id = made.json().workspace.id;
  assert.equal((await call(a, 'GET', '/api/workspaces')).json().active, id, 'the creator is switched into it');
  assert.equal((await call(a, 'POST', '/api/workspaces', { name: `${TAG} c` })).statusCode, 409, 'names are unique, ignoring case');
  assert.equal((await call(a, 'PATCH', `/api/workspaces/${id}`, { name: `${TAG} C2` })).statusCode, 200);
  assert.equal((await call(a, 'GET', '/api/settings')).json().settings.general.name, `${TAG} C2`);
  await rawPrisma.workspace.delete({ where: { id } });
});

test('an existing account can be added to this workspace, and the role grid matches what the server enforces', async () => {
  const a = await login(`${TAG}ad@test.local`), n = await login(`${TAG}an@test.local`);
  await call(a, 'POST', '/api/workspaces/switch', { id: wsB.id });
  const body = { email: `${TAG}an@test.local`, name: 'An', role: 'VIEWER', password: 'Another-Pass-123' };
  const dup = await call(a, 'POST', '/api/users', body);
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().exists, true);
  const joined = await call(a, 'POST', '/api/users', { ...body, addExisting: true });
  assert.equal(joined.statusCode, 200);
  assert.equal(joined.json().user.role, 'ANALYST', 'the existing role is kept');
  assert.equal((await call(a, 'GET', '/api/users')).json().users.some((u) => u.id === analyst.id), true);
  await call(a, 'DELETE', `/api/workspaces/${wsB.id}/members/${analyst.id}`);

  // Team > Roles says analysts cannot manage tasks and viewers cannot export; the server has to agree.
  const task = { name: 't', type: 'AUDIT', config: { limit: 1 }, budget: 10, sched: { freq: 'DAILY', days: [1], time: '09:00' } };
  assert.equal((await call(n, 'POST', '/api/tasks', task)).statusCode, 403);
  assert.equal((await call(a, 'POST', '/api/tasks', task)).statusCode, 201);
  assert.equal((await call(n, 'GET', '/api/leads/export.csv')).statusCode, 200);
  const hash = await bcrypt.hash(PW, 4);
  const viewer = await rawPrisma.user.create({ data: { email: `${TAG}vw@test.local`, name: 'V', passwordHash: hash, role: 'VIEWER', memberships: { create: { workspaceId: wsA.id } }, activeWorkspaceId: wsA.id } });
  const v = await login(`${TAG}vw@test.local`);
  assert.equal((await call(v, 'GET', '/api/leads/export.csv')).statusCode, 403);
  assert.equal((await call(v, 'GET', '/api/export/leads')).statusCode, 403);
  assert.equal((await call(v, 'GET', '/api/leads')).statusCode, 200, 'viewers can still read');
  assert.equal((await call(n, 'GET', '/api/credits')).statusCode, 403, 'analysts do not see billing');
  await rawPrisma.user.delete({ where: { id: viewer.id } });
});

test('audit tasks can target a collection of this workspace, and the wizard can ask for the first run time', async () => {
  const a = await login(`${TAG}ad@test.local`);
  const sched = { freq: 'WEEKLY', days: [1, 3], time: '09:30' };
  const nr = (await call(a, 'POST', '/api/tasks/next-run', sched)).json();
  assert.ok(new Date(nr.nextRunAt) > new Date());
  assert.ok(nr.timezone);
  const mk = (collectionId) => call(a, 'POST', '/api/tasks', { name: 'col audit', type: 'AUDIT', config: { limit: 5, collectionId }, budget: 100, sched });
  assert.equal((await mk('nope')).statusCode, 400, 'unknown collection is refused');
  const col = (await call(a, 'POST', '/api/collections', { name: `${TAG}col` })).json().collection;
  const ok = await mk(col.id);
  assert.equal(ok.statusCode, 201);
  assert.equal(ok.json().task.config.collectionId, col.id);
});
