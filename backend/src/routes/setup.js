// First-run setup: while the database has no users, anyone who can open the page may create the first administrator.
// After that these routes refuse, so they cannot be used to add accounts.
import bcrypt from 'bcryptjs';
import { rawPrisma } from '../db.js';
import { parse, z } from '../lib/http.js';
import { config } from '../config.js';

export default async function setupRoutes(app) {
  app.get('/api/setup/status', async () => ({ needsSetup: (await rawPrisma.user.count()) === 0 }));

  app.post('/api/setup', async (req, reply) => {
    const b = parse(z.object({
      name: z.string().trim().min(1).max(100),
      email: z.string().email(),
      password: z.string().min(10, 'Use at least 10 characters').max(200),
      workspaceName: z.string().trim().min(1).max(80).default('My workspace'),
    }), req.body);
    // The count and the create share one transaction, so two people racing on a fresh install cannot both become admin.
    const user = await rawPrisma.$transaction(async (tx) => {
      if ((await tx.user.count()) > 0) return null;
      // The migrations create one empty workspace; the admin names it.
      const first = await tx.workspace.findFirst({ orderBy: { createdAt: 'asc' } });
      const ws = first ? await tx.workspace.update({ where: { id: first.id }, data: { name: b.workspaceName } }) : await tx.workspace.create({ data: { name: b.workspaceName } });
      const u = await tx.user.create({ data: { email: b.email.toLowerCase(), name: b.name, role: 'ADMIN', passwordHash: await bcrypt.hash(b.password, 11), activeWorkspaceId: ws.id, memberships: { create: { workspaceId: ws.id } } } });
      // A safety net on credits from day one; the admin can change it on the API Usage page.
      await tx.creditLimit.upsert({ where: { scope_subject: { scope: 'GLOBAL', subject: '*' } }, update: {}, create: { scope: 'GLOBAL', subject: '*', dailyCredits: 100000 } });
      return u;
    }, { isolationLevel: 'Serializable' });
    if (!user) return reply.code(409).send({ error: 'This installation is already set up. Sign in instead.' });
    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '7d' });
    reply.setCookie('token', token, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, maxAge: 7 * 86400 });
    await rawPrisma.activityLog.create({ data: { userId: user.id, action: 'auth.setup' } }).catch(() => {});
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role } };
  });
}
