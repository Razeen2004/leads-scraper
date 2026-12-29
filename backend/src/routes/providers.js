import { prisma } from '../db.js';
import { parse, z, requireRole } from '../lib/http.js';
import { ENDPOINTS } from '../scrapier/endpoints.js';
import { dayStart } from '../scrapier/budget.js';
import { config } from '../config.js';
import { getSettings, saveSettings } from '../lib/settings.js';
import { getScrapierKey, keyStatus, saveScrapierKey } from '../lib/secrets.js';
import { forgetBalance } from '../scrapier/client.js';

// Human names for the Scrapier endpoints we use. The data comes from one provider (Scrapier); each endpoint is a data source.
export const LABELS = {
  maps: ['Google Maps', 'Business discovery'], seo: ['Website SEO audit', 'Website auditing'], tech: ['Technology lookup', 'Stack and hosting detection'], contact: ['Contact extractor', 'Emails and phone numbers'],
  adsMeta: ['Meta Ad Library', 'Advertising signals'], adsGoogle: ['Google Ads Transparency', 'Advertising signals'], adsTiktok: ['TikTok Ads', 'Advertising signals'], adsLinkedin: ['LinkedIn Ad Library', 'Advertising signals'],
  keywords: ['Google keyword data', 'Search demand'], ideas: ['Google autocomplete', 'Search ideas'], serp: ['Google search results', 'Search rankings'], aiOverview: ['Google AI Overview', 'AI search citations'],
  jobsIndeed: ['Indeed jobs', 'Hiring signals'], jobsLinkedin: ['LinkedIn jobs', 'Hiring signals'], crunchbase: ['Crunchbase companies', 'Funding and company data'], linkedinCompany: ['LinkedIn company details', 'Company profiles'], trustpilot: ['Trustpilot', 'Reputation'],
};

export default async function providerRoutes(app) {
  app.get('/api/providers', { preHandler: app.auth }, async () => {
    const since = new Date(Date.now() - 30 * 864e5);
    const mStart = dayStart();
    const [calls, limit] = await Promise.all([
      prisma.apiCall.findMany({ where: { createdAt: { gte: since < mStart ? since : mStart } }, select: { createdAt: true, endpoint: true, ok: true, cached: true, credits: true, durationMs: true, statusText: true } }),
      prisma.creditLimit.findUnique({ where: { scope_subject: { scope: 'GLOBAL', subject: '*' } } }),
    ]);
    const disabled = new Set(getSettings().disabledEndpoints);
    const providers = Object.entries(ENDPOINTS).map(([key, cfg]) => {
      const mine = calls.filter((c) => c.endpoint === cfg.slug && c.createdAt >= since);
      const live = mine.filter((c) => !c.cached);
      const okLive = live.filter((c) => c.ok);
      const month = calls.filter((c) => c.endpoint === cfg.slug && c.createdAt >= mStart && c.ok && !c.cached).reduce((a, c) => a + c.credits, 0);
      const success = live.length ? okLive.length / live.length : null;
      const avgMs = okLive.length ? Math.round(okLive.reduce((a, c) => a + c.durationMs, 0) / okLive.length) : null;
      const status = disabled.has(key) ? 'Disabled' : !live.length ? 'No recent calls' : success < 0.9 && live.length >= 5 ? 'Degraded' : 'Connected';
      return { key, name: LABELS[key]?.[0] || key, category: LABELS[key]?.[1] || cfg.module, module: cfg.module, enabled: !disabled.has(key), status, avgMs, success, calls: okLive.length, failed: live.length - okLive.length, cached: mine.length - live.length, creditsToday: month, costPerCall: cfg.cost };
    });
    return { providers, dailyLimit: limit?.dailyCredits ?? null };
  });

  app.patch('/api/providers/:key', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const { key } = req.params;
    if (!ENDPOINTS[key]) return reply.code(404).send({ error: 'Unknown data source' });
    const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
    const rest = getSettings().disabledEndpoints.filter((k) => k !== key);
    await saveSettings({ disabledEndpoints: enabled ? rest : [...rest, key] });
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'settings.updated', meta: { sections: [`${enabled ? 'enabled' : 'disabled'} ${LABELS[key]?.[0] || key}`] } } });
    return { ok: true };
  });

  // Which Scrapier API key is in use and where it came from. The key itself is never returned, only its last four characters.
  app.get('/api/providers/key', { preHandler: [app.auth, requireRole('ADMIN')] }, async () => keyStatus());

  // Check a key (the one typed in, or the one in use) against the free account endpoint. No credits.
  const checkKey = async (key) => {
    const t = Date.now();
    try {
      const res = await fetch(`${config.SCRAPIER_BASE_URL}/me`, { headers: { 'X-API-Key': key, 'User-Agent': 'Mozilla/5.0 scrapier-platform' }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return { ok: false, status: res.status, ms: Date.now() - t, error: res.status === 401 || res.status === 403 ? 'Scrapier rejected this key' : `Scrapier answered ${res.status}` };
      const d = await res.json().catch(() => ({}));
      return { ok: true, status: res.status, ms: Date.now() - t, balance: d?.credits?.balance ?? null, plan: d?.plan ?? null };
    } catch (e) { return { ok: false, error: e.name === 'TimeoutError' ? 'Timed out after 15 s' : 'Could not reach Scrapier' }; }
  };

  app.post('/api/providers/test', { preHandler: [app.auth, requireRole('ADMIN')] }, async () => {
    const key = await getScrapierKey();
    if (!key) return { ok: false, error: 'No Scrapier API key is set. Add one above.' };
    return checkKey(key);
  });

  // Save a key from the dashboard. It is checked first, so a typo never replaces a working key.
  app.put('/api/providers/key', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req, reply) => {
    const { key } = parse(z.object({ key: z.string().trim().min(10).max(200) }), req.body);
    const r = await checkKey(key);
    if (!r.ok) return reply.code(400).send({ error: r.error || 'That key did not work. It was not saved.' });
    await saveScrapierKey(key);
    forgetBalance();
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'settings.updated', meta: { sections: ['Scrapier API key'] } } });
    return { ok: true, ...(await keyStatus()), balance: r.balance };
  });

  // Remove the dashboard key; the server environment key (if any) is used again.
  app.delete('/api/providers/key', { preHandler: [app.auth, requireRole('ADMIN')] }, async (req) => {
    await saveScrapierKey(null);
    forgetBalance();
    await prisma.activityLog.create({ data: { userId: req.user.sub, action: 'settings.updated', meta: { sections: ['Scrapier API key removed'] } } });
    return { ok: true, ...(await keyStatus()) };
  });

  app.get('/api/providers/events', { preHandler: app.auth }, async () => {
    const calls = await prisma.apiCall.findMany({ where: { ok: false, createdAt: { gte: new Date(Date.now() - 30 * 864e5) } }, orderBy: { createdAt: 'desc' }, take: 10, select: { createdAt: true, endpoint: true, statusText: true } });
    const nameOf = Object.fromEntries(Object.entries(ENDPOINTS).map(([k, c]) => [c.slug, LABELS[k]?.[0] || c.slug]));
    return { events: calls.map((c) => ({ at: c.createdAt, provider: nameOf[c.endpoint] || c.endpoint, message: `Call failed (${c.statusText}), no credits charged`, level: 'Warning' })) };
  });
}
