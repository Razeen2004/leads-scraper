import { prisma } from '../db.js';
import { parse, z } from '../lib/http.js';

// Global search: leads (name, domain, address, category), saved searches and collections.
export default async function searchAllRoutes(app) {
  app.get('/api/find', { preHandler: app.auth }, async (req) => {
    const { q } = parse(z.object({ q: z.string().trim().min(2).max(100) }), req.query);
    const has = { contains: q, mode: 'insensitive' };
    const [leads, searches, collections] = await Promise.all([
      prisma.lead.findMany({ where: { OR: [{ name: has }, { domain: has }, { address: has }, { category: has }, { search: { location: has } }] }, orderBy: { score: 'desc' }, take: 6, select: { id: true, name: true, domain: true, score: true, search: { select: { location: true } } } }),
      prisma.search.findMany({ where: { OR: [{ name: has }, { query: has }, { location: has }] }, orderBy: { createdAt: 'desc' }, take: 4, select: { id: true, name: true, query: true, location: true } }),
      prisma.collection.findMany({ where: { name: has }, take: 4, select: { id: true, name: true } }),
    ]);
    return { leads: leads.map((l) => ({ id: l.id, name: l.name, domain: l.domain, score: l.score, location: l.search?.location || '' })), searches, collections };
  });
}
