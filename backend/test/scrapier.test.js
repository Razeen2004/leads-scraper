// Offline tests: Scrapier is replaced by a fake fetch, so these never spend credits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/db.js';
import { scrapierCall, BudgetExceeded } from '../src/scrapier/client.js';
import { getSettings } from '../src/lib/settings.js';
import { placeToLead, scoreLead, summariseAudit, isPitchable } from '../src/lib/leads.js';

const TAG = `t${Date.now()}`;
let user, search;
const okFetch = (calls) => async (url) => { calls.push(url); return { ok: true, status: 200, json: async () => ({ success: true, data: { places: [{ name: 'A', place_id: 'p1' }], next_cursor: null } }) }; };

test.before(async () => {
  user = await prisma.user.create({ data: { email: `${TAG}@test.local`, name: 'T', passwordHash: 'x', role: 'MANAGER' } });
  search = await prisma.search.create({ data: { userId: user.id, name: 't', query: 'q', location: 'l', maxResults: 100, budget: 25 } });
  await prisma.creditLimit.create({ data: { scope: 'USER', subject: user.id, dailyCredits: 15 } });
});
test.after(async () => {
  await prisma.apiCache.deleteMany({ where: { endpoint: 'google-maps', response: { path: ['data', 'places', '0', 'name'], equals: 'A' } } });
  await prisma.creditLimit.deleteMany({ where: { subject: user.id } });
  await prisma.apiCall.deleteMany({ where: { userId: user.id } });
  await prisma.search.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
});

test('a data source switched off in Settings makes no call and costs nothing', async () => {
  const off = getSettings().disabledEndpoints;
  off.push('maps');
  try {
    const calls = [];
    assert.equal(await scrapierCall('maps', `${TAG} disabled`, { userId: user.id, fetchImpl: okFetch(calls) }), null);
    assert.equal(calls.length, 0);
  } finally { off.splice(off.indexOf('maps'), 1); }
});

test('a paid call is charged, logged and cached; a repeat is free', async () => {
  const calls = [];
  const a = await scrapierCall('maps', `${TAG} one`, { userId: user.id, search, fetchImpl: okFetch(calls) });
  assert.equal(a.data.places[0].name, 'A');
  assert.equal(search.spent, 10);
  const b = await scrapierCall('maps', `${TAG} one`, { userId: user.id, search, fetchImpl: okFetch(calls) });
  assert.equal(b.data.places[0].name, 'A');
  assert.equal(calls.length, 1, 'second call must come from cache');
  assert.equal(search.spent, 10);
});

test('the per-user daily limit blocks a call that would exceed it', async () => {
  const calls = [];
  await assert.rejects(scrapierCall('maps', `${TAG} two`, { userId: user.id, fetchImpl: okFetch(calls) }), BudgetExceeded);
  assert.equal(calls.length, 0, 'no request may be sent once the limit is hit');
});

test('the per-search budget blocks too', async () => {
  const small = { ...search, spent: 20, budget: 25 };
  await assert.rejects(scrapierCall('maps', `${TAG} three`, { userId: null, search: small, fetchImpl: okFetch([]) }), (e) => e.scope === 'search');
});

test('failed calls are free and logged', async () => {
  const bad = async () => ({ ok: false, status: 503 });
  const r = await scrapierCall('seo', `https://${TAG}.example`, { userId: null, fetchImpl: bad, retryDelayMs: 1 });
  assert.equal(r, null);
  const row = await prisma.apiCall.findFirst({ where: { endpoint: 'seo-audit-tool', ok: false }, orderBy: { createdAt: 'desc' } });
  assert.equal(row.credits, 0);
  await prisma.apiCall.delete({ where: { id: row.id } });
});

test('scoring follows the weights in Settings', () => {
  const w = getSettings().scoring, keep = { ...w };
  try {
    Object.assign(w, { website: 20, demand: 40, contact: 40 });
    const l = placeToLead({ name: 'Bob', place_id: 'y', website: '', phone: '123', avg_rating: 3.8, total_reviews: 40, full_address: 'a' });
    assert.equal(scoreLead(l).score, 20 + 24 + 16 + 20); // no site 20, demand 60% of 40, rating 40% of 40, phone half of 40
  } finally { Object.assign(w, keep); }
});

test('lead mapping and scoring', () => {
  const l = placeToLead({ name: 'Bob Plumbing', place_id: 'x', website: '', phone: '123', avg_rating: 3.8, total_reviews: 40, full_address: 'a' });
  const { score, signals } = scoreLead(l);
  assert.equal(score, 88); // default weights 50/25/25: no site 50 + demand 15 + rating 10 + phone 13
  assert.ok(signals.length === 4);
  assert.equal(isPitchable({ name: 'Big Co', reviews: 900 }), false);
  const a = summariseAudit({ data: { pages: [{ url: 'https://x.test/', is_loaded: true, is_viewport: false, is_title: true, is_title_enough_long: true, is_meta_description: false, is_h1: true, broken_links_count: 2 }] } });
  assert.ok(a.failed.includes('No mobile viewport tag') && a.failed.includes('Missing meta description') && a.failed.includes('Broken links'));
  assert.ok(a.health < 100 && a.health > 0);
});

test('audit rules score a weak and a clean page', async () => {
  const { buildAudit } = await import('../src/lib/audit.js');
  const clean = buildAudit({ url: 'https://ok.test/', is_loaded: true, is_viewport: true, is_title: true, is_title_enough_long: true, is_meta_description: true, is_meta_description_enough_long: true, is_h1: true, is_h1_only_one: true, is_doctype: true, is_character_encode: true, is_content_enough_long: true, is_too_enough_links: true, robots_file_exists: true, favicon_exists: true, is_google_analytics_object: true, json_ld: { is_json_ld: true }, microdata: { is_microdata: false } });
  assert.equal(clean.health, 100);
  const weak = buildAudit({ url: 'http://bad.test/', is_loaded: true, is_viewport: false, is_title: false, is_h1: false, is_meta_description: false });
  assert.ok(weak.health < 50);
  assert.ok(weak.opportunities.length > 0);
});
