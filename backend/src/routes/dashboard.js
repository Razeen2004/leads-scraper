import { prisma } from '../db.js';
import { locate } from '../lib/geo.js';
import { parse, z } from '../lib/http.js';
import { spentToday, dayStart } from '../scrapier/budget.js';
import { serviceFor } from './sales.js';

const COUNTRY = { US: 'United States', GB: 'United Kingdom', UK: 'United Kingdom', CA: 'Canada', AE: 'United Arab Emirates', AU: 'Australia', IE: 'Ireland', DE: 'Germany', FR: 'France', IN: 'India' };
const DAY = 86400000;
const QUAL = ['QUALIFIED', 'CONTACTED', 'WON'];
const LABEL = { NEW: 'New', QUALIFIED: 'Qualified', CONTACTED: 'Contacted', WON: 'Won', LOST: 'Lost' };

// Counts items into n equal time buckets between from and to.
const bucket = (items, at, from, to, n) => {
  const out = Array(n).fill(0);
  const span = (to - from) / n;
  for (const it of items) { const t = +at(it); if (t >= from && t < to) out[Math.min(n - 1, Math.floor((t - from) / span))]++; }
  return out;
};

export default async function dashboardRoutes(app) {
  // A few cheap numbers that change whenever the workspace's data does. The browser polls this every few seconds and
  // only reloads a screen when the answer changes, so live updates cost almost nothing while nothing is happening.
  app.get('/api/live', { preHandler: app.auth }, async () => {
    const [leads, latest, running, engineRuns, hv] = await Promise.all([
      prisma.lead.count(),
      prisma.lead.findFirst({ orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
      prisma.taskRun.aggregate({ where: { status: 'RUNNING' }, _count: true, _sum: { spent: true } }),
      prisma.engineRun.count(),
      prisma.harvestJob.aggregate({ _count: true, _sum: { spent: true, leads: true, queriesDone: true }, where: { status: 'RUNNING' } }).then(async (r) => ({ ...r, total: await prisma.harvestJob.count({ where: { status: { not: 'RUNNING' } } }) })),
    ]);
    return { leads, latest: latest?.createdAt || null, running: running._count + hv._count, harvest: [hv._count, hv._sum.spent || 0, hv._sum.leads || 0, hv._sum.queriesDone || 0, hv.total], spent: running._sum.spent || 0, engineRuns, tasks: await prisma.taskRun.count() };
  });

  app.get('/api/dashboard', { preHandler: app.auth }, async (req) => {
    const { days } = parse(z.object({ days: z.coerce.number().int().refine((d) => d >= 1 && d <= 366).default(30) }), req.query);
    const now = Date.now();
    const since = now - days * DAY;
    const prevSince = since - days * DAY;

    const [leads, audits, adRuns, acts, limit] = await Promise.all([
      prisma.lead.findMany({ include: { search: { select: { location: true } }, assignedTo: { select: { name: true } } } }),
      prisma.audit.findMany({ select: { createdAt: true } }),
      prisma.engineRun.findMany({ where: { engine: 'ads', status: 'DONE' }, select: { createdAt: true, input: true, summary: true } }),
      prisma.activityLog.findMany({ where: { NOT: { action: { startsWith: 'auth.' } } }, orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { name: true } } } }),
      prisma.creditLimit.findFirst({ where: { scope: 'GLOBAL' } }),
    ]);

    const inRange = (d, a, b) => +d >= a && +d < b;
    const discovered = leads.filter((l) => inRange(l.createdAt, since, now));
    const qualified = discovered.filter((l) => QUAL.includes(l.status));
    // A lead audited from its drawer stores the audit time inside the audit JSON; standalone audits have their own table.
    const auditTimes = [...audits.map((a) => a.createdAt), ...leads.filter((l) => l.audit?.at).map((l) => new Date(l.audit.at))];
    const advActive = adRuns.filter((r) => (r.summary?.totalAds || 0) > 0);
    const kpi = (cur, prev, spark) => ({ value: cur, prev, spark });
    const cnt = (arr, at, a, b) => arr.filter((x) => inRange(at(x), a, b)).length;
    const kpis = [
      kpi(discovered.length, cnt(leads, (l) => l.createdAt, prevSince, since), bucket(leads, (l) => l.createdAt, since, now, 16)),
      kpi(qualified.length, cnt(leads.filter((l) => QUAL.includes(l.status)), (l) => l.createdAt, prevSince, since), bucket(leads.filter((l) => QUAL.includes(l.status)), (l) => l.createdAt, since, now, 16)),
      kpi(cnt(auditTimes, (t) => t, since, now), cnt(auditTimes, (t) => t, prevSince, since), bucket(auditTimes, (t) => t, since, now, 16)),
      kpi(cnt(advActive, (r) => r.createdAt, since, now), cnt(advActive, (r) => r.createdAt, prevSince, since), bucket(advActive, (r) => r.createdAt, since, now, 16)),
    ];

    // Charts always cover the same windows: 30 days, 13 weeks, 12 months, each against the period before.
    const series = (n, unit) => {
      const span = n * unit;
      return { cur: bucket(leads, (l) => l.createdAt, now - span, now, n), prev: bucket(leads, (l) => l.createdAt, now - 2 * span, now - span, n), start: new Date(now - span).toISOString(), unit };
    };
    const charts = { D: series(30, DAY), W: series(13, 7 * DAY), M: series(12, 30 * DAY) };

    const opps = {};
    for (const l of discovered) { const s = serviceFor(l); opps[s] = (opps[s] || 0) + 1; }

    const cities = new Map();
    for (const l of leads) {
      const city = (l.search?.location || '').split(',')[0].trim();
      if (!city) continue;
      const cc = (l.address || '').trim().split(/\s+/).pop();
      const country = COUNTRY[cc] || cc || '';
      const k = `${city}|${country}`;
      const c = cities.get(k) || { n: city, c: country, t: 0, q: 0, p: 0, scoreSum: 0 };
      c.t++; if (QUAL.includes(l.status)) c.q++; if (l.audit?.health != null && l.audit.health < 50) c.p++; c.scoreSum += l.score;
      cities.set(k, c);
    }

    const toRow = (l) => ({
      id: l.id, name: l.name, domain: l.domain || '', website: l.website, city: (l.search?.location || '').split(',')[0].trim(), country: COUNTRY[(l.address || '').trim().split(/\s+/).pop()] || '',
      industry: (l.category || '').split(/[;,]/)[0].trim() || '—', health: l.audit?.health ?? null, score: l.score, service: serviceFor(l), status: LABEL[l.status],
      email: l.email, phone: l.phone, assignedTo: l.assignedTo?.name || null, signals: l.signals, failed: l.audit?.failed || [], improvements: l.audit?.issues || [], reviews: l.reviews, rating: l.rating, tags: l.tags, at: l.createdAt,
    });
    const rows = leads.slice().sort((a, b) => b.score - a.score).slice(0, 40).map(toRow);
    const latest = leads.slice().sort((a, b) => +b.createdAt - +a.createdAt).slice(0, 40).map(toRow); // what the live feed shows: newest first, as they arrive

    const used = await spentToday();
    const d = new Date();
    return {
      days, kpis, charts, opps: Object.entries(opps).map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n), totalLeads: leads.length,
      cities: [...cities.values()].map(({ scoreSum, ...c }) => ({ ...c, s: Math.round(scoreSum / c.t), g: locate(c.n, c.c) })),
      rows, latest, activity: acts.map((a) => ({ action: a.action, meta: a.meta, at: a.createdAt, user: a.user?.name || null })),
      credits: { used, limit: limit?.dailyCredits ?? null, projected: Math.round(used / Math.max(1 / 24, (Date.now() - dayStart().getTime()) / 864e5)) },
    };
  });
}
