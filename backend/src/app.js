import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import searchRoutes from './routes/searches.js';
import leadRoutes from './routes/leads.js';
import usageRoutes from './routes/usage.js';
import teamRoutes from './routes/team.js';
import collectionRoutes from './routes/collections.js';
import auditRoutes from './routes/audits.js';
import engineRoutes from './routes/engines.js';
import salesRoutes from './routes/sales.js';
import dashboardRoutes from './routes/dashboard.js';
import taskRoutes from './routes/tasks.js';
import activityRoutes from './routes/activity.js';
import settingsRoutes from './routes/settings.js';
import notificationRoutes from './routes/notifications.js';
import providerRoutes from './routes/providers.js';
import searchAllRoutes from './routes/search.js';
import { prisma, rawPrisma, ctx } from './db.js';
import { resolveWorkspace } from './lib/workspaces.js';
import workspaceRoutes from './routes/workspaces.js';
import importRoutes from './routes/imports.js';
import harvestRoutes from './routes/harvest.js';
import setupRoutes from './routes/setup.js';
import { keyStatus } from './lib/secrets.js';

export async function buildApp({ logger = true } = {}) {
  const app = Fastify({ logger: logger ? { level: 'info', redact: ['req.headers.authorization', 'req.headers.cookie'] } : false });

  await app.register(cors, { origin: config.CORS_ORIGIN, credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: config.JWT_SECRET, cookie: { cookieName: 'token', signed: false } });

  // The token proves who someone is; their current role and active flag come from the database (cached for 10 s),
  // so deactivating a user or changing a role takes effect within seconds, not after the 7-day token expires.
  // One store per request: the auth hook fills in the workspace, and the scoped Prisma client reads it from there.
  app.addHook('onRequest', (req, reply, done) => { ctx.run({}, done); });
  const seen = new Map();
  app.decorate('forgetUser', (id) => seen.delete(id));
  app.decorate('auth', async (req, reply) => {
    try { await req.jwtVerify(); } catch { return reply.code(401).send({ error: 'Please sign in' }); }
    let u = seen.get(req.user.sub);
    if (!u || Date.now() - u.at > 10_000) {
      const row = await rawPrisma.user.findUnique({ where: { id: req.user.sub }, select: { role: true, active: true, activeWorkspaceId: true } });
      u = { role: row?.role, active: !!row?.active, ws: row?.active ? await resolveWorkspace(req.user.sub, row.role, row.activeWorkspaceId) : null, at: Date.now() };
      seen.set(req.user.sub, u);
    }
    if (!u.active) return reply.code(401).send({ error: 'Please sign in' });
    req.user.role = u.role;
    req.user.ws = u.ws;
    const store = ctx.getStore();
    if (store) store.ws = u.ws;
  });

  app.setErrorHandler((err, req, reply) => {
    const status = err.statusCode || (err.name === 'BudgetExceeded' ? 402 : err.code === 'P2025' ? 404 : 500); // P2025: the record does not exist (or is in another workspace)
    if (status >= 500) req.log.error(err);
    reply.code(status).send({ error: status >= 500 ? 'Something went wrong on the server' : err.code === 'P2025' ? 'Not found' : err.message, ...(err.issues ? { issues: err.issues } : {}), ...(err.scope ? { scope: err.scope } : {}) });
  });

  app.get('/api/health', async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, scrapierKeySet: (await keyStatus()).set };
  });

  for (const r of [authRoutes, searchRoutes, leadRoutes, usageRoutes, teamRoutes, collectionRoutes, auditRoutes, engineRoutes, salesRoutes, dashboardRoutes, taskRoutes, activityRoutes, settingsRoutes, notificationRoutes, providerRoutes, searchAllRoutes, workspaceRoutes, importRoutes, harvestRoutes, setupRoutes]) await app.register(r);
  return app;
}
