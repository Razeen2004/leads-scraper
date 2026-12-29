import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { scrapierCall } from '../scrapier/client.js';
import { buildAudit } from '../lib/audit.js';
import { domainOf } from '../lib/leads.js';

const url = z.string().trim().min(3).max(300).transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`)).refine((v) => { try { return !!new URL(v).hostname.includes('.'); } catch { return false; } }, 'Enter a valid website address');

export default async function auditRoutes(app) {
  const canRun = requireRole('ADMIN', 'MANAGER', 'ANALYST');

  // Runs one homepage audit: 10 credits, or free when the same URL was audited before (cached).
  app.post('/api/audits', { preHandler: [app.auth, canRun] }, async (req, reply) => {
    const { url: target } = parse(z.object({ url }), req.body);
    const data = await scrapierCall('seo', target, { userId: req.user.sub });
    const built = buildAudit(data?.data?.pages?.[0]);
    if (!built) return reply.code(502).send({ error: 'The audit failed and no credits were charged. Try again in a moment.' });
    const audit = await prisma.audit.create({
      data: {
        userId: req.user.sub, url: target, domain: domainOf(target) || target,
        health: built.health, seo: built.seo, tech: built.tech, issues: built.issues, opportunities: built.opportunities, raw: data.data.pages[0],
      },
    });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'audit.created', target: audit.id, meta: { domain: audit.domain, health: audit.health } } });
    return reply.code(201).send({ audit });
  });

  app.get('/api/audits', { preHandler: app.auth }, async () => ({
    audits: await prisma.audit.findMany({ orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, domain: true, url: true, health: true, createdAt: true } }),
  }));

  app.get('/api/audits/:id', { preHandler: app.auth }, async (req, reply) => {
    const audit = await prisma.audit.findUnique({ where: { id: req.params.id } });
    if (!audit) return reply.code(404).send({ error: 'Not found' });
    return { audit };
  });
}
