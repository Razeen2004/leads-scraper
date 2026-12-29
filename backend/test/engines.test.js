// Engine tests: global fetch is replaced, so nothing here can reach Scrapier or spend credits.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { prisma } = await import('../src/db.js');
const { executeRun } = await import('../src/engines/index.js');
const { keywordScore } = await import('../src/engines/seo.js');
const { sentiment } = await import('../src/engines/sales.js');

const TAG = `e${Date.now()}`;
const realFetch = globalThis.fetch;
const hits = [];
const respond = (body) => ({ ok: true, status: 200, json: async () => body });
const ROUTES = {
  'google-search': (q) => ({ success: true, data: { results: [{ url: 'https://rival.test/a', position: 1 }, { url: `https://www.${TAG}.test/page`, position: 6 }] } }),
  'google-ai-overview': () => ({ success: true, data: { overview: { has_ai_overview: true, ai_overview: { cited_domains: [{ domain: 'rival.test', citations: 1 }], source_count: 1 } } } }),
  'google-keyword-data': () => ({ success: true, data: { keywords: [{ keyword: 'a', search_volume: 5000, ranking_difficulty: 20, exact_cost_per_click: 3 }, { keyword: 'b', has_data: false }] } }),
  'indeed-jobs': () => ({ success: true, data: { jobs: [{ position_name: 'Web dev', company: 'Acme', location: 'Austin', url: 'https://i/1' }, { position_name: 'SEO', company: 'Acme', url: 'https://i/2' }, { position_name: 'Cook', company: 'Diner', url: 'https://i/3' }], next_cursor: null } }),
  'linkedin-jobs': () => ({ success: true, data: { jobs: [], next_cursor: null } }),
  'trustpilot': () => ({ success: true, data: { reviews: [{ reviewRatingScore: 1 }, { reviewRatingScore: 2 }, { reviewRatingScore: 3 }] } }),
  'crunchbase-companies': () => ({ success: true, data: { company: { name: 'X', website: `https://${TAG}.test`, total_funding_usd: 5e6 } } }),
  'google-ads-transparency': () => ({ success: true, data: { ads: [{ creativeId: 'c1', advertiserName: 'X', numberOfDaysShown: 90, format: 'TEXT' }] } }),
  'facebook-ad-library': () => { throw Object.assign(new Error('x'), { never: true }); },
};
globalThis.fetch = async (url) => {
  const slug = String(url).split('/api/v2/')[1]?.split(/[/?]/)[0];
  hits.push(slug);
  if (slug === 'facebook-ad-library') return { ok: false, status: 500, json: async () => ({ success: false, error: 'down' }), text: async () => 'down' };
  const f = ROUTES[slug];
  if (!f) throw new Error(`unexpected endpoint ${slug}`);
  return respond(f());
};

let user;
test.before(async () => { user = await prisma.user.create({ data: { email: `${TAG}@test.local`, name: 'T', passwordHash: 'x', role: 'MANAGER' } }); });
test.after(async () => {
  globalThis.fetch = realFetch;
  await prisma.engineRun.deleteMany({ where: { userId: user.id } });
  await prisma.apiCall.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
});

const start = async (engine, input, budget) => {
  const run = await prisma.engineRun.create({ data: { userId: user.id, engine, input, budget } });
  await executeRun(run.id);
  const done = await prisma.engineRun.findUnique({ where: { id: run.id } });
  const records = await prisma.engineRecord.findMany({ where: { runId: run.id } });
  return { run: done, records };
};

test('rank engine finds the domain position and charges 10 credits', async () => {
  const { run, records } = await start('seo', { mode: 'rank', query: `${TAG} plumber`, domain: `${TAG}.test`, country: 'us' }, 10);
  assert.equal(run.status, 'DONE');
  assert.equal(run.spent, 10);
  assert.equal(records[0].data.position, 6);
});

test('geo engine flags a gap when AI answers and the domain is not cited', async () => {
  const { run, records } = await start('seo', { mode: 'geo', query: `${TAG} geo`, domain: `${TAG}.test`, country: 'us' }, 20);
  assert.equal(run.status, 'DONE');
  assert.equal(records[0].data.cited, false);
  assert.equal(records[0].score, 90);
});

test('keyword engine skips keywords with no data and scores the rest', async () => {
  const { run, records } = await start('seo', { mode: 'keywords', keywords: [`${TAG} a`, `${TAG} b`], country: 'us' }, 20);
  assert.equal(run.status, 'DONE');
  assert.equal(records.length, 1);
  assert.ok(keywordScore({ search_volume: 5000, ranking_difficulty: 20, exact_cost_per_click: 3 }) > keywordScore({ search_volume: 5000, ranking_difficulty: 90 }));
});

test('jobs engine groups openings by company', async () => {
  const { run, records } = await start('jobs', { query: `${TAG} dev`, location: 'Austin', sources: ['indeed', 'linkedin'], pages: 1 }, 20);
  assert.equal(run.status, 'DONE');
  const acme = records.find((r) => r.kind === 'company' && r.key === 'acme');
  assert.equal(acme.data.openings, 2);
  assert.ok(acme.score > records.find((r) => r.key === 'diner').score);
});

test('sales engine builds a prospect profile from funding and reviews', async () => {
  const { run, records } = await start('sales', { company: `${TAG} Co`, sources: ['crunchbase', 'trustpilot'] }, 40);
  assert.equal(run.status, 'DONE');
  assert.equal(run.spent, 40);
  assert.ok(records[0].data.signals.some((s) => s.includes('Raised')));
  assert.equal(sentiment([{ reviewRatingScore: 5 }]).average, 5);
});

test('ads engine keeps going when one library fails, and failed calls cost nothing', async () => {
  const { run, records } = await start('ads', { advertiser: `${TAG} Shop`, domain: `${TAG}.test`, platforms: ['meta', 'google'], country: 'US' }, 20);
  assert.equal(run.status, 'DONE');
  assert.equal(run.summary.errors.length, 1);
  assert.equal(run.spent, 10);
  assert.equal(records.filter((r) => r.kind === 'ad').length, 1);
});

test('a run stops at its own budget before making the call', async () => {
  const before = hits.length;
  const { run } = await start('seo', { mode: 'geo', query: `${TAG} cap`, domain: `${TAG}.test`, country: 'us' }, 10);
  assert.match(run.note, /budget of 10/);
  assert.equal(run.spent, 0);
  assert.equal(hits.length, before, 'no request may be sent');
});

test('a required source that fails ends the run as FAILED without saving a fake result', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes('google-search') ? { ok: false, status: 500, json: async () => ({}) } : orig(url));
  const { run, records } = await start('seo', { mode: 'rank', query: `${TAG} down`, domain: `${TAG}.test`, country: 'us' }, 10);
  globalThis.fetch = orig;
  assert.equal(run.status, 'FAILED');
  assert.equal(run.spent, 0);
  assert.equal(records.length, 0);
});

test('analyse mode ranks each keyword, merges volume, and checks AI answers when asked', async () => {
  const { run, records } = await start('seo', { mode: 'analyse', domain: `${TAG}.test`, keywords: [`${TAG} one`, `${TAG} two`], ai: true, country: 'us' }, 100);
  assert.equal(run.status, 'DONE');
  assert.equal(run.spent, 20 + 2 * 10 + 2 * 20);
  const ranks = records.filter((r) => r.kind === 'rank');
  assert.equal(ranks.length, 2);
  assert.equal(ranks[0].data.position, 6);
  assert.equal(records.filter((r) => r.kind === 'geo').length, 2);
  assert.equal(run.summary.top10, 2);
});
