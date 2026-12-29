import { prisma } from '../db.js';

// What this person may see: everyone's, their own, and (for admins) the admin-only ones.
const visibleTo = (u) => ({ OR: [{ userId: null, adminOnly: false }, { userId: u.sub }, ...(u.role === 'ADMIN' ? [{ adminOnly: true }] : [])] });
const KEEP_DAYS = 30;

export default async function notificationRoutes(app) {
  app.get('/api/notifications', { preHandler: app.auth }, async (req) => {
    const rows = await prisma.notification.findMany({
      where: { createdAt: { gte: new Date(Date.now() - KEEP_DAYS * 864e5) }, ...visibleTo(req.user), NOT: { states: { some: { userId: req.user.sub, dismissed: true } } } },
      orderBy: { createdAt: 'desc' }, take: 100, include: { states: { where: { userId: req.user.sub } } },
    });
    const items = rows.map(({ states, ...n }) => ({ ...n, read: !!states[0]?.read }));
    return { items, unread: items.filter((n) => !n.read).length };
  });

  const mark = async (req, ids, data) => {
    for (const notificationId of ids) {
      await prisma.notificationState.upsert({ where: { notificationId_userId: { notificationId, userId: req.user.sub } }, create: { notificationId, userId: req.user.sub, ...data }, update: data });
    }
  };

  app.post('/api/notifications/read-all', { preHandler: app.auth }, async (req) => {
    const unread = await prisma.notification.findMany({ where: { ...visibleTo(req.user), NOT: { states: { some: { userId: req.user.sub, read: true } } } }, select: { id: true } });
    await mark(req, unread.map((n) => n.id), { read: true });
    return { marked: unread.length };
  });

  app.post('/api/notifications/:id/read', { preHandler: app.auth }, async (req) => { await mark(req, [req.params.id], { read: true }); return { ok: true }; });
  app.delete('/api/notifications/:id', { preHandler: app.auth }, async (req) => { await mark(req, [req.params.id], { read: true, dismissed: true }); return { ok: true }; });
}
