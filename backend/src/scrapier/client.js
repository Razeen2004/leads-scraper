import crypto from 'node:crypto';
import { getSettings } from '../lib/settings.js';
import { config } from '../config.js';
import { getScrapierKey } from '../lib/secrets.js';
import { prisma } from '../db.js';
import { ENDPOINTS } from './endpoints.js';
import { reserve, release, BudgetExceeded } from './budget.js';

export class ApiFatal extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'ApiFatal';
    this.statusCode = statusCode;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function cacheKeyOf(slug, params) {
  const sorted = Object.fromEntries(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));
  return crypto.createHash('md5').update(JSON.stringify([slug, sorted])).digest('hex');
}

// The only place in the app that talks to Scrapier. Order of events for every call:
//   cache hit -> return free; else budget guard reserves credits; call the API (retrying blips);
//   failures are free and are logged; successes are cached and written to the ledger.
export async function scrapierCall(ep, value, { userId, search, run, module: moduleOverride, extra = {}, fetchImpl = fetch, retryDelayMs = 10_000 } = {}) {
  const cfg = ENDPOINTS[ep];
  if (!cfg) throw new Error(`Unknown endpoint ${ep}`);
  const params = { [cfg.param]: value, ...cfg.extra, ...extra };
  const key = cacheKeyOf(cfg.slug, params);
  const module = moduleOverride || cfg.module;
  const capped = search || run; // whichever job this call belongs to; its budget is enforced below
  const base = { userId: userId || null, searchId: search?.id || null, runId: run?.id || null, module, endpoint: cfg.slug, cacheKey: key };

  const hit = await prisma.apiCache.findUnique({ where: { key } });
  if (hit) {
    await prisma.apiCall.create({ data: { ...base, credits: 0, ok: true, cached: true, statusText: 'cache' } });
    return hit.response;
  }

  const apiKey = await getScrapierKey();
  if (!apiKey) throw new ApiFatal('No Scrapier API key is set. An admin can add one under Data Providers.', 503);
  // An admin switched this data source off (Data Providers): no call, no charge. Callers treat null as a failed lookup.
  if (getSettings().disabledEndpoints.includes(ep)) return null;

  const reservation = await reserve({ cost: cfg.cost, userId, module, search: capped });
  const started = Date.now();
  try {
    const url = `${config.SCRAPIER_BASE_URL}/${cfg.slug}/?${new URLSearchParams(params)}`;
    let data = null;
    let status = 'ok';
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetchImpl(url, {
          // Cloudflare error 1010 blocks default client User-Agents.
          headers: { 'X-API-Key': apiKey, 'User-Agent': 'Mozilla/5.0 scrapier-platform' },
          signal: AbortSignal.timeout(120_000),
        });
        if (res.status === 429 && attempt < 3) { await sleep(retryDelayMs * (attempt + 1)); continue; }
        if (!res.ok) {
          status = `HTTP ${res.status}`;
          if (res.status === 401 || res.status === 403) throw new ApiFatal('Scrapier rejected the API key', 502);
          if (res.status === 402) throw new ApiFatal('Scrapier account is out of credits', 402);
          break;
        }
        data = await res.json();
        break;
      } catch (e) {
        if (e instanceof ApiFatal) throw e;
        status = `ERR ${e.name}`;
        if (attempt < 3) { await sleep(retryDelayMs * (attempt + 1)); continue; }
      }
    }
    if (data && data.success === false) { data = null; status = 'api-failed'; }

    const durationMs = Date.now() - started;
    if (!data) {
      // Failed calls are free: log them with 0 credits and never cache.
      await prisma.apiCall.create({ data: { ...base, credits: 0, ok: false, statusText: status, durationMs } });
      return null;
    }
    const charged = typeof data.credits_charged === 'number' ? data.credits_charged : cfg.cost;
    await prisma.$transaction([
      prisma.apiCache.upsert({ where: { key }, update: { response: data }, create: { key, endpoint: cfg.slug, response: data } }),
      prisma.apiCall.create({ data: { ...base, credits: charged, ok: true, statusText: 'ok', durationMs } }),
      ...(search ? [prisma.search.update({ where: { id: search.id }, data: { spent: { increment: charged } } })] : []),
      ...(run ? [prisma.engineRun.update({ where: { id: run.id }, data: { spent: { increment: charged } } })] : []),
    ]);
    if (capped) capped.spent += charged;
    return data;
  } finally {
    release(reservation);
  }
}

export { BudgetExceeded };

// Account balance on Scrapier's side. /me is not a paid endpoint; only the balance and plan are returned
// (the response also contains the account owner's name and email, which we never pass on).
let balanceCache = { at: 0, value: null };
export const forgetBalance = () => { balanceCache = { at: 0, value: null }; };
export async function scrapierBalance({ fetchImpl = fetch } = {}) {
  const apiKey = await getScrapierKey();
  if (!apiKey) return null;
  if (Date.now() - balanceCache.at < 60_000) return balanceCache.value;
  try {
    const res = await fetchImpl(`${config.SCRAPIER_BASE_URL}/me`, {
      headers: { 'X-API-Key': apiKey, 'User-Agent': 'Mozilla/5.0 scrapier-platform' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return balanceCache.value;
    const d = await res.json();
    const value = { balance: d?.credits?.balance ?? null, plan: d?.plan ?? null, checkedAt: new Date().toISOString() };
    balanceCache = { at: Date.now(), value };
    return value;
  } catch {
    return balanceCache.value;
  }
}
