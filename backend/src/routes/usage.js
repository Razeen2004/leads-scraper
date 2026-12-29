import { LABELS } from './providers.js';
import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { dayStart, spentToday } from '../scrapier/budget.js';
import { MODULES } from '../scrapier/endpoints.js';
import { scrapierBalance } from '../scrapier/client.js';

export default async function usageRoutes(app) {
  app.get('/api/usage', { preHandler: app.auth }, async (req) => {
    const { days } = parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }), req.query);
    const now = new Date();
    const dayKey = (d) => d.toISOString().slice(0, 10);
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
    const mStart = new Date(Math.min(dayStart().getTime(), Date.now() - 7 * 864e5));
    const [calls, users, limits, searches] = await Promise.all([
      prisma.apiCall.findMany({ where: { createdAt: { gte: since < mStart ? since : mStart } }, select: { createdAt: true, credits: true, module: true, userId: true, searchId: true, ok: true, cached: true, endpoint: true, statusText: true } }),
      prisma.user.findMany({ select: { id: true, name: true } }),
      prisma.creditLimit.findMany(),
      prisma.search.findMany({ select: { id: true, name: true } }),
    ]);

    // Today (UTC), for the headline numbers. The limit resets at midnight UTC.
    const dStart = dayStart();
    const used = calls.filter((c) => c.createdAt >= dStart && c.ok && !c.cached).reduce((a, c) => a + c.credits, 0);
    const elapsed = Math.max(1 / 24, (now.getTime() - dStart.getTime()) / 864e5);
    const weekCredits = calls.filter((c) => c.createdAt >= new Date(dStart.getTime() - 6 * 864e5) && c.ok && !c.cached).reduce((a, c) => a + c.credits, 0);
    const avgPerDay = Math.round(weekCredits / 7);
    const hoursLeft = Math.max(0, Math.round((1 - elapsed) * 24));
    const global = limits.find((l) => l.scope === 'GLOBAL');

    // The selected range: daily credits split by Scrapier endpoint.
    const inRange = calls.filter((c) => c.createdAt >= since);
    const daily = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(since.getTime() + i * 86400000);
      daily.push({ day: dayKey(d), perEndpoint: {} });
    }
    const idx = Object.fromEntries(daily.map((d, i) => [d.day, i]));
    const byModule = {}, byUser = {}, bySearch = {};
    let rangeTotal = 0, failed = 0, cached = 0;
    for (const c of inRange) {
      if (!c.ok) { failed++; continue; }
      if (c.cached) { cached++; continue; }
      rangeTotal += c.credits;
      const row = daily[idx[dayKey(c.createdAt)]];
      if (row) row.perEndpoint[c.endpoint] = (row.perEndpoint[c.endpoint] || 0) + c.credits;
      byModule[c.module] = (byModule[c.module] || 0) + c.credits;
      if (c.userId) byUser[c.userId] = (byUser[c.userId] || 0) + c.credits;
      if (c.searchId) bySearch[c.searchId] = (bySearch[c.searchId] || 0) + c.credits;
    }
    const top = [
      ...Object.entries(bySearch).map(([id, credits]) => ({ name: searches.find((x) => x.id === id)?.name || 'Search', type: 'Search', credits })),
      ...Object.entries(byUser).map(([id, credits]) => ({ name: users.find((u) => u.id === id)?.name || 'User', type: 'User', credits })),
    ].sort((a, b) => b.credits - a.credits).slice(0, 6);

    const events = inRange.filter((c) => !c.ok).sort((a, b) => b.createdAt - a.createdAt).slice(0, 8)
      .map((c) => ({ at: c.createdAt, source: c.endpoint, message: `Call failed (${c.statusText}), no credits charged`, level: 'Warning' }));

    return {
      today: { used, limit: global?.dailyCredits ?? null, avgPerDay, projected: Math.round(used / elapsed), hoursLeft },
      labels: Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [k, v[0]])),
      range: { days, total: rangeTotal, failedCalls: failed, cachedCalls: cached, daily },
      byModule: Object.entries(byModule).map(([module, credits]) => ({ module, credits })).sort((a, b) => b.credits - a.credits),
      top, events, limits, scrapier: await scrapierBalance(),
    };
  });

  // Sidebar widget for admins and managers (Team > Roles: "View billing and credits"): Scrapier account balance and today's use against our own limit.
  app.get('/api/credits', { preHandler: [app.auth, requireRole('ADMIN', 'MANAGER')] }, async () => {
    const global = await prisma.creditLimit.findUnique({ where: { scope_subject: { scope: 'GLOBAL', subject: '*' } } });
    return { scrapier: await scrapierBalance(), today: { used: await spentToday(), limit: global?.dailyCredits ?? null } };
  });

  app.get('/api/limits', { preHandler: [app.auth, requireRole('ADMIN')] }, async () => ({ limits: await prisma.creditLimit.findMany(), modules: MODULES }));

  app.put('/api/limits', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req) => {
    const b = parse(z.object({ scope: z.enum(['GLOBAL', 'USER', 'MODULE']), subject: z.string().default('*'), dailyCredits: z.number().int().min(0).max(10_000_000) }), req.body);
    const subject = b.scope === 'GLOBAL' ? '*' : b.subject;
    const limit = await prisma.creditLimit.upsert({ where: { scope_subject: { scope: b.scope, subject } }, update: { dailyCredits: b.dailyCredits }, create: { scope: b.scope, subject, dailyCredits: b.dailyCredits } });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'limit.set', target: `${b.scope}:${subject}`, meta: { dailyCredits: b.dailyCredits } } });
    return { limit };
  });

}

export { spentToday };
