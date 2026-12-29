import { prisma, rawPrisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { listWorkspaces } from '../lib/workspaces.js';

const name = z.string().trim().min(2).max(60);

export default async function workspaceRoutes(app) {
  // The workspaces this person can use, and which one they are in now.
  app.get('/api/workspaces', { preHandler: app.auth }, async (req) => ({ active: req.user.ws, workspaces: await listWorkspaces(req.user.sub, req.user.role) }));

  app.post('/api/workspaces/switch', { preHandler: app.auth }, async (req, reply) => {
    const { id } = parse(z.object({ id: z.string().min(1) }), req.body);
    const mine = await listWorkspaces(req.user.sub, req.user.role);
    if (!mine.some((w) => w.id === id)) return reply.code(404).send({ error: 'Workspace not found' });
    await rawPrisma.user.update({ where: { id: req.user.sub }, data: { activeWorkspaceId: id } });
    app.forgetUser(req.user.sub);
    return { active: id };
  });

  // Admins and managers can start a workspace. The creator joins it and is switched into it.
  app.post('/api/workspaces', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER')] }, async (req, reply) => {
    const b = parse(z.object({ name }), req.body);
    const dup = await rawPrisma.workspace.findFirst({ where: { name: { equals: b.name, mode: 'insensitive' } } });
    if (dup) return reply.code(409).send({ error: 'A workspace with this name already exists' });
    const ws = await rawPrisma.workspace.create({ data: { name: b.name, members: { create: { userId: req.user.sub } } } });
    await rawPrisma.user.update({ where: { id: req.user.sub }, data: { activeWorkspaceId: ws.id } });
    app.forgetUser(req.user.sub);
    await rawPrisma.activityLog.create({ data: { userId: req.user.sub, workspaceId: ws.id, action: 'workspace.created', target: ws.id, meta: { name: ws.name } } });
    return reply.code(201).send({ workspace: { id: ws.id, name: ws.name, leads: 0, members: 1, collections: 0 } });
  });

  app.patch('/api/workspaces/:id', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const b = parse(z.object({ name }), req.body);
    const cur = await rawPrisma.workspace.findUnique({ where: { id: req.params.id } });
    if (!cur) return reply.code(404).send({ error: 'Workspace not found' });
    const dup = await rawPrisma.workspace.findFirst({ where: { id: { not: cur.id }, name: { equals: b.name, mode: 'insensitive' } } });
    if (dup) return reply.code(409).send({ error: 'A workspace with this name already exists' });
    const ws = await rawPrisma.workspace.update({ where: { id: cur.id }, data: { name: b.name } });
    await rawPrisma.activityLog.create({ data: { userId: req.user.sub, workspaceId: ws.id, action: 'workspace.renamed', target: ws.id, meta: { from: cur.name, name: ws.name } } });
    return { workspace: { id: ws.id, name: ws.name } };
  });

  // Members of one workspace (admins can manage any, so these take an explicit id and ignore the active one).
  app.get('/api/workspaces/:id/members', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req) => ({
    members: (await rawPrisma.workspaceMember.findMany({ where: { workspaceId: req.params.id }, include: { user: { select: { id: true, name: true, email: true, role: true } } } })).map((m) => m.user),
  }));

  app.post('/api/workspaces/:id/members', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const { userId } = parse(z.object({ userId: z.string().min(1) }), req.body);
    const [ws, user] = await Promise.all([rawPrisma.workspace.findUnique({ where: { id: req.params.id } }), rawPrisma.user.findUnique({ where: { id: userId } })]);
    if (!ws || !user) return reply.code(404).send({ error: 'Workspace or user not found' });
    await rawPrisma.workspaceMember.upsert({ where: { workspaceId_userId: { workspaceId: ws.id, userId } }, create: { workspaceId: ws.id, userId }, update: {} });
    await rawPrisma.activityLog.create({ data: { userId: req.user.sub, workspaceId: ws.id, action: 'workspace.member_added', target: userId, meta: { name: user.name } } });
    app.forgetUser(userId);
    return reply.code(201).send({ ok: true });
  });

  app.delete('/api/workspaces/:id/members/:userId', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const left = await rawPrisma.workspaceMember.count({ where: { userId: req.params.userId } });
    if (left <= 1) return reply.code(400).send({ error: 'Every person must belong to at least one workspace' });
    await rawPrisma.workspaceMember.deleteMany({ where: { workspaceId: req.params.id, userId: req.params.userId } });
    await rawPrisma.user.updateMany({ where: { id: req.params.userId, activeWorkspaceId: req.params.id }, data: { activeWorkspaceId: null } });
    app.forgetUser(req.params.userId);
    return { ok: true };
  });
}
