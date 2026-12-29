import { z } from 'zod';
import { arr, num, clamp, unwrap, hostOf, sameSite } from './util.js';

// SEO and GEO. Three modes:
//   keywords  volume, difficulty and cost per click for up to 10 keywords (20 credits)
//   rank      where a domain sits in Google for a query (10 credits)
//   geo       whether Google's AI Overview answers the query and whether the domain is cited (20 credits)
export const input = z.object({
  mode: z.enum(['keywords', 'rank', 'geo', 'analyse']),
  keywords: z.array(z.string().trim().min(2).max(120)).max(10).default([]),
  ai: z.boolean().default(false), // analyse mode: also check Google's AI Overview for each keyword
  query: z.string().trim().min(2).max(200).optional(),
  domain: z.string().trim().max(200).optional(),
  country: z.string().trim().length(2).default('us'),
  withIdeas: z.boolean().default(false),
}).superRefine((v, ctx) => {
  if (v.mode === 'analyse' && (v.keywords.length === 0 || v.keywords.length > 5)) ctx.addIssue({ code: 'custom', message: 'Add 1 to 5 keywords', path: ['keywords'] });
  if (v.mode === 'analyse' && !v.domain) ctx.addIssue({ code: 'custom', message: 'Add the domain to analyse', path: ['domain'] });
  if (v.mode === 'keywords' && v.keywords.length === 0) ctx.addIssue({ code: 'custom', message: 'Add at least one keyword', path: ['keywords'] });
  if ((v.mode === 'rank' || v.mode === 'geo') && !v.query) ctx.addIssue({ code: 'custom', message: 'Add a search query', path: ['query'] });
  if ((v.mode === 'rank' || v.mode === 'geo') && !v.domain) ctx.addIssue({ code: 'custom', message: 'Add the domain to check', path: ['domain'] });
});

export const estimate = (i) => (i.mode === 'analyse' ? 20 + i.keywords.length * (10 + (i.ai ? 20 : 0)) : i.mode === 'keywords' ? 20 + (i.withIdeas ? 10 : 0) : i.mode === 'rank' ? 10 : 20);

// Opportunity favours demand that is winnable: high volume, low difficulty, paid competition shows commercial value.
// Scrapier lists cited domains as {domain, citations} objects, in order of appearance.
export const citedOf = (ai) => {
  const fromDomains = arr(ai?.cited_domains).map((c) => hostOf(typeof c === 'string' ? c : c?.domain));
  return (fromDomains.length ? fromDomains : arr(ai?.sources).map((x) => hostOf(x.domain || x.url))).filter(Boolean);
};

export const keywordScore = (k) => {
  const vol = num(k.search_volume) || 0;
  const diff = num(k.ranking_difficulty);
  const demand = Math.min(60, Math.log10(vol + 1) * 12);
  const ease = diff == null ? 15 : (100 - diff) * 0.3;
  const money = Math.min(10, (num(k.exact_cost_per_click) || 0) * 3);
  return clamp(demand + ease + money);
};

// Keyword, rank and AI-answer checks for one domain in a single run. Failed sources are skipped, never faked.
async function analyse(i, ctx) {
  const country = i.country.toUpperCase();
  const kw = await ctx.step('keywords', i.keywords.join(','), { extra: { country }, label: 'keyword data' });
  const stats = new Map(arr(unwrap(kw).keywords).map((k) => [String(k.keyword).toLowerCase(), k]));
  let tracked = 0, top3 = 0, top10 = 0, aiChecked = 0, aiCited = 0;
  for (const q of i.keywords) {
    const r = await ctx.step('serp', q, { extra: { countryCode: i.country.toLowerCase() }, label: `rank: ${q}` });
    if (r) {
      const results = arr(unwrap(r).results);
      const hit = results.find((x) => sameSite(x.url, i.domain));
      const k = stats.get(q.toLowerCase()) || {};
      const position = hit ? num(hit.position) : null;
      tracked++; if (position != null && position <= 3) top3++; if (position != null && position <= 10) top10++;
      await ctx.save('rank', q, position == null ? 0 : clamp(110 - position * 10), { query: q, domain: hostOf(i.domain), position, url: hit?.url || null, leader: results[0] ? hostOf(results[0].url) : null, volume: num(k.search_volume), difficulty: num(k.ranking_difficulty), cpc: num(k.exact_cost_per_click) });
    }
    if (i.ai) {
      const g = await ctx.step('aiOverview', q, { extra: { country_code: i.country.toLowerCase() }, label: `AI answer: ${q}` });
      if (g) {
        const ov = unwrap(g).overview || unwrap(g).data?.overview || {};
        const ai = ov.ai_overview || {};
        const cited = citedOf(ai);
        const idx = cited.findIndex((c) => sameSite(c, i.domain));
        aiChecked++; if (idx >= 0) aiCited++;
        await ctx.save('geo', q, !ov.has_ai_overview ? 30 : idx >= 0 ? 25 : 90, { query: q, hasAiOverview: !!ov.has_ai_overview, cited: idx >= 0, position: idx >= 0 ? idx + 1 : null, topSource: cited[0] || null, citedDomains: [...new Set(cited)].slice(0, 10) });
      }
    }
  }
  if (tracked === 0 && aiChecked === 0) throw new Error('No source answered. No credits were charged.');
  return { domain: hostOf(i.domain), country, tracked, top3, top10, notRanked: tracked - top10, aiChecked, aiCited };
}

export async function run(i, ctx) {
  if (i.mode === 'analyse') return analyse(i, ctx);
  if (i.mode === 'keywords') {
    const r = await ctx.step('keywords', i.keywords.join(','), { extra: { country: i.country.toUpperCase() }, label: 'keywords', required: true });
    const rows = arr(unwrap(r).keywords).filter((k) => k.has_data !== false);
    for (const k of rows) await ctx.save('keyword', k.keyword, keywordScore(k), { keyword: k.keyword, volume: num(k.search_volume), difficulty: num(k.ranking_difficulty), cpc: num(k.exact_cost_per_click), paidCompetitors: num(k.paid_competitors), serpFeatures: arr(k.serp_features), country: i.country.toUpperCase() });
    if (i.withIdeas) {
      const s = await ctx.step('ideas', i.keywords[0], { label: 'ideas' });
      for (const row of arr(unwrap(s).suggestions)) for (const [key, v] of Object.entries(row)) if (key.startsWith('suggestion_')) await ctx.save('idea', String(v), null, { idea: v, seed: row.keyword });
    }
    const best = rows.slice().sort((a, b) => keywordScore(b) - keywordScore(a))[0];
    return { keywords: rows.length, best: best ? { keyword: best.keyword, volume: num(best.search_volume) } : null };
  }

  if (i.mode === 'rank') {
    const r = await ctx.step('serp', i.query, { extra: { countryCode: i.country.toLowerCase() }, label: 'serp', required: true });
    const results = arr(unwrap(r).results);
    const hit = results.find((x) => sameSite(x.url, i.domain));
    const position = hit ? num(hit.position) : null;
    const out = { query: i.query, domain: hostOf(i.domain), position, found: !!hit, url: hit?.url || null, top: results.slice(0, 10).map((x) => ({ position: x.position, host: hostOf(x.url), title: x.title })) };
    // A site that is not on page one is a prospect; position 4 to 10 is the cheapest to improve.
    out.opportunity = position == null ? 85 : position <= 3 ? 20 : position <= 10 ? 70 : 60;
    await ctx.save('rank', `${i.query}|${hostOf(i.domain)}`, out.opportunity, out);
    return out;
  }

  const r = await ctx.step('aiOverview', i.query, { extra: { country_code: i.country.toLowerCase() }, label: 'geo', required: true });
  const d = unwrap(r);
  const ov = d.overview || d.data?.overview || {};
  const ai = ov.ai_overview || {};
  const cited = citedOf(ai);
  const mentioned = cited.some((c) => sameSite(c, i.domain));
  const out = { query: i.query, domain: hostOf(i.domain), hasAiOverview: !!ov.has_ai_overview, cited: mentioned, citedDomains: [...new Set(cited)].slice(0, 15), sourceCount: ai.source_count ?? cited.length, wordCount: ai.word_count ?? null };
  // GEO gap: Google answers the query with AI and this site is not among the sources.
  out.opportunity = !out.hasAiOverview ? 30 : mentioned ? 25 : 90;
  out.verdict = !out.hasAiOverview ? 'Google shows no AI answer for this query yet.' : mentioned ? 'The domain is cited in the AI answer.' : 'AI answer exists and the domain is not cited. GEO gap to pitch.';
  await ctx.save('geo', `${i.query}|${hostOf(i.domain)}`, out.opportunity, out);
  return out;
}
