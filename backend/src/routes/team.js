import bcrypt from 'bcryptjs';
import { prisma, rawPrisma } from '../db.js';
import { notify } from '../lib/notify.js';
import { parse, z, requireRole } from '../lib/http.js';

const safe = { id: true, email: true, name: true, role: true, active: true, createdAt: true };

export default async function teamRoutes(app) {
  app.get('/api/users', { preHandler: app.auth }, async (req) => {
    const [users, last, searches] = await Promise.all([
      prisma.user.findMany({ where: { memberships: { some: { workspaceId: req.user.ws } } }, select: { ...safe, _count: { select: { leads: true } } }, orderBy: { createdAt: 'asc' } }),
      prisma.activityLog.groupBy({ by: ['userId'], _max: { createdAt: true } }),
      prisma.search.groupBy({ by: ['userId'], _count: { _all: true } }),
    ]);
    return {
      users: users.map(({ _count, ...u }) => ({
        ...u,
        assignedLeads: _count.leads,
        searches: searches.find((x) => x.userId === u.id)?._count._all || 0,
        lastActive: last.find((x) => x.userId === u.id)?._max.createdAt || null,
      })),
    };
  });

  app.post('/api/users', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const b = parse(z.object({ email: z.string().email(), name: z.string().min(1).max(100), role: z.enum(['ADMIN', 'MANAGER', 'ANALYST', 'VIEWER']), password: z.string().min(10).max(200), addExisting: z.boolean().optional() }), req.body);
    const exists = await rawPrisma.user.findUnique({ where: { email: b.email.toLowerCase() }, select: { ...safe } });
    if (exists && b.addExisting) {
      // Someone who already has an account (from another workspace) joins this one; their role and password are untouched.
      await rawPrisma.workspaceMember.upsert({ where: { workspaceId_userId: { workspaceId: req.user.ws, userId: exists.id } }, create: { workspaceId: req.user.ws, userId: exists.id }, update: {} });
      app.forgetUser(exists.id);
      await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'workspace.member_added', target: exists.id, meta: { name: exists.name } } });
      return reply.code(200).send({ user: exists, added: true });
    }
    if (exists) return reply.code(409).send({ error: 'A user with this email already exists', exists: true });
    const user = await prisma.user.create({ data: { email: b.email.toLowerCase(), name: b.name, role: b.role, passwordHash: await bcrypt.hash(b.password, 11), activeWorkspaceId: req.user.ws, memberships: { create: { workspaceId: req.user.ws } } }, select: safe });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'user.created', target: user.id } });
    await notify('team', { title: 'Team member added', body: `${user.name} was added to the workspace.`, href: '/team', cta: 'View team', adminOnly: true });
    return reply.code(201).send({ user });
  });

  app.patch('/api/users/:id', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const b = parse(z.object({ role: z.enum(['ADMIN', 'MANAGER', 'ANALYST', 'VIEWER']).optional(), active: z.boolean().optional() }), req.body);
    if (req.params.id === req.user.sub && (b.active === false || (b.role && b.role !== 'ADMIN'))) {
      return reply.code(400).send({ error: 'You cannot remove your own admin access' });
    }
    const user = await prisma.user.update({ where: { id: req.params.id }, data: b, select: safe });
    app.forgetUser(user.id);
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'user.updated', target: user.id, meta: { ...b, name: user.name } } });
    return { user };
  });
}
