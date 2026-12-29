import { z } from 'zod';
import { arr, num, clamp, unwrap, hostOf } from './util.js';

// Sales intelligence: a company profile for a prospect. Crunchbase gives funding and size (20 credits),
// Trustpilot gives customer sentiment (20 credits). Unhappy customers and fresh funding both mean budget and pain.
export const input = z.object({
  company: z.string().trim().min(2).max(200),
  domain: z.string().trim().max(200).optional(),
  linkedinUrl: z.string().trim().url().optional(),
  sources: z.array(z.enum(['crunchbase', 'trustpilot', 'linkedin'])).min(1).default(['crunchbase', 'trustpilot']),
});

export const estimate = (i) => i.sources.reduce((s, x) => s + (x === 'linkedin' ? 10 : 20), 0);

export function sentiment(reviews) {
  const scores = arr(reviews).map((r) => num(r.reviewRatingScore)).filter((n) => n != null);
  if (!scores.length) return null;
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return { sample: scores.length, average: Math.round(avg * 10) / 10, low: scores.filter((s) => s <= 2).length };
}

export async function run(i, ctx) {
  const p = { company: i.company, domain: i.domain ? hostOf(i.domain) : null, signals: [] };
  if (i.sources.includes('crunchbase')) {
    const r = await ctx.step('crunchbase', i.company, { label: 'crunchbase' });
    const c = unwrap(r).company;
    if (c) {
      Object.assign(p, { legalName: c.legal_name, description: c.short_description, website: c.website, founded: c.founded_date, hq: c.hq_location, industries: arr(c.industries), fundingUsd: num(c.total_funding_usd), founders: arr(c.founders) });
      p.domain = p.domain || hostOf(c.website);
      if (p.fundingUsd) p.signals.push(`Raised $${Math.round(p.fundingUsd / 1e6)}M`);
    }
  }
  if (i.sources.includes('linkedin') && i.linkedinUrl) {
    const r = await ctx.step('linkedinCompany', i.linkedinUrl, { label: 'linkedin' });
    const c = unwrap(r).company;
    if (c) { p.employees = num(c.employee_count); p.size = c.size; p.industry = c.industry; if (p.employees) p.signals.push(`${p.employees} employees`); }
  }
  if (i.sources.includes('trustpilot') && p.domain) {
    const r = await ctx.step('trustpilot', p.domain, { label: 'trustpilot' });
    const s = sentiment(unwrap(r).reviews);
    if (s) { p.reviews = s; if (s.average < 3.5) p.signals.push(`Customer rating ${s.average} of 5 on recent reviews`); }
  }
  // Prospect score: size and funding mean budget; poor reviews mean a problem you can sell against.
  let score = 30;
  if (p.fundingUsd) score += 20;
  if (p.employees) score += p.employees > 200 ? 5 : 15;
  if (p.reviews) score += p.reviews.average < 3.5 ? 25 : 5;
  p.score = clamp(score);
  await ctx.save('company', (p.domain || i.company).toLowerCase(), p.score, p);
  return { company: i.company, score: p.score, signals: p.signals };
}
