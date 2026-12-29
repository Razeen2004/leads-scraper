import { prisma } from '../db.js';

export class BudgetExceeded extends Error {
  constructor(message, scope) {
    super(message);
    this.name = 'BudgetExceeded';
    this.scope = scope;
    this.statusCode = 402;
  }
}

export function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

// Credit limits reset at midnight UTC.
export function dayStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// Credits reserved by calls that are in flight, so parallel calls cannot overshoot a limit together.
const inflight = { global: 0, user: new Map(), module: new Map(), search: new Map() };
const bump = (map, key, n) => map.set(key, (map.get(key) || 0) + n);

export async function spentToday({ userId, module } = {}) {
  const where = { createdAt: { gte: dayStart() }, ok: true };
  if (userId) where.userId = userId;
  if (module) where.module = module;
  const r = await prisma.apiCall.aggregate({ where, _sum: { credits: true } });
  return r._sum.credits || 0;
}

// Throws BudgetExceeded when this call would break the search budget or any daily limit.
// On success it reserves the credits; call release() with the real charge when the call ends.
export async function reserve({ cost, userId, module, search }) {
  if (search && (search.spent + (inflight.search.get(search.id) || 0) + cost > search.budget)) {
    throw new BudgetExceeded(`Search budget of ${search.budget} credits reached`, 'search');
  }
  const limits = await prisma.creditLimit.findMany({
    where: { OR: [{ scope: 'GLOBAL' }, { scope: 'USER', subject: userId || '-' }, { scope: 'MODULE', subject: module }] },
  });
  for (const l of limits) {
    let spent, pending;
    if (l.scope === 'GLOBAL') { spent = await spentToday(); pending = inflight.global; }
    else if (l.scope === 'USER') { spent = await spentToday({ userId }); pending = inflight.user.get(userId) || 0; }
    else { spent = await spentToday({ module }); pending = inflight.module.get(module) || 0; }
    if (spent + pending + cost > l.dailyCredits) {
      throw new BudgetExceeded(`Daily ${l.scope.toLowerCase()} limit of ${l.dailyCredits} credits reached`, l.scope.toLowerCase());
    }
  }
  inflight.global += cost;
  if (userId) bump(inflight.user, userId, cost);
  bump(inflight.module, module, cost);
  if (search) bump(inflight.search, search.id, cost);
  return { cost, userId, module, searchId: search?.id };
}

export function release(res) {
  inflight.global -= res.cost;
  if (res.userId) bump(inflight.user, res.userId, -res.cost);
  bump(inflight.module, res.module, -res.cost);
  if (res.searchId) bump(inflight.search, res.searchId, -res.cost);
}
