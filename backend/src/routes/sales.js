import { prisma } from '../db.js';
import { parse, z } from '../lib/http.js';

// What to pitch a lead, from what we know about it. First matching rule wins.
export function serviceFor(l) {
  if (!l.website) return 'Website build';
  const h = l.audit?.health;
  if (h != null && h < 60) return 'Website redesign';
  if (h != null && (l.audit.failed || []).some((t) => /title|description|H1/i.test(t))) return 'Technical SEO';
  if ((l.reviews ?? 0) < 50) return 'Local SEO';
  return 'Paid advertising';
}

const top = (arr) => { const c = {}; for (const x of arr) c[x] = (c[x] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'; };
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export default async function salesRoutes(app) {
  // Pipeline numbers computed from the Lead table: nothing here is estimated.
  app.get('/api/sales/summary', { preHandler: app.auth }, async (req) => {
    const { days } = parse(z.object({ days: z.coerce.number().int().refine((d) => [30, 90, 365].includes(d)).default(30) }), req.query);
    const since = new Date(Date.now() - days * 86400000);
    const leads = await prisma.lead.findMany({ where: { createdAt: { gte: since } }, select: { status: true, category: true, website: true, reviews: true, audit: true, contactedAt: true, wonAt: true, createdAt: true } });
    const qualified = leads.filter((l) => ['QUALIFIED', 'CONTACTED', 'WON'].includes(l.status));
    const contacted = leads.filter((l) => ['CONTACTED', 'WON'].includes(l.status));
    const won = leads.filter((l) => l.status === 'WON');
    const closeDays = won.filter((l) => l.contactedAt && l.wonAt).map((l) => Math.round((l.wonAt - l.contactedAt) / 86400000));
    // Won deals by period: 4 weeks for 30 days, months otherwise.
    const n = days === 30 ? 4 : days === 90 ? 3 : 12;
    const span = (days * 86400000) / n;
    const buckets = Array.from({ length: n }, (_, i) => ({ start: new Date(since.getTime() + i * span), won: 0 }));
    for (const l of won) { const t = (l.wonAt || l.createdAt).getTime(); const i = Math.min(n - 1, Math.max(0, Math.floor((t - since.getTime()) / span))); buckets[i].won++; }
    const segs = new Map();
    // Google lists several categories per place; the first is the main one.
    for (const l of leads) { const k = (l.category || '').split(/[;,]/)[0].trim() || 'Uncategorised'; const g = segs.get(k) || { name: k, leads: 0, won: 0, svc: [] }; g.leads++; if (l.status === 'WON') g.won++; g.svc.push(serviceFor(l)); segs.set(k, g); }
    return {
      days, discovered: leads.length, qualified: qualified.length, contacted: contacted.length, won: won.length,
      medianDaysToClose: median(closeDays),
      buckets: buckets.map((b) => ({ start: b.start, won: b.won })),
      segments: [...segs.values()].map((g) => ({ name: g.name, leads: g.leads, won: g.won, service: top(g.svc) })).sort((a, b) => b.leads - a.leads).slice(0, 30),
    };
  });

  // Company profiles built by the sales engine, newest per company.
  app.get('/api/sales/profiles', { preHandler: app.auth }, async () => {
    const runs = await prisma.engineRun.findMany({ where: { engine: 'sales', status: 'DONE' }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, createdAt: true } });
    const at = new Map(runs.map((r) => [r.id, r.createdAt]));
    const recs = await prisma.engineRecord.findMany({ where: { runId: { in: runs.map((r) => r.id) }, kind: 'company' }, orderBy: { createdAt: 'desc' } });
    const seen = new Set();
    return { profiles: recs.filter((r) => (seen.has(r.key) ? false : seen.add(r.key))).map((r) => ({ ...r.data, at: at.get(r.runId) })) };
  });
}
