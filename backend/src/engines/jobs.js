import { z } from 'zod';
import { arr, num, clamp, unwrap, daysSince } from './util.js';

// Job opportunities. A company hiring for marketing, web or sales roles is telling you what it needs.
// Each page is 10 credits; results are grouped by company so repeat hirers rise to the top.
export const input = z.object({
  query: z.string().trim().min(2).max(120),
  location: z.string().trim().max(120).default(''),
  sources: z.array(z.enum(['indeed', 'linkedin'])).min(1).default(['indeed', 'linkedin']),
  pages: z.number().int().min(1).max(5).default(1),
});

export const estimate = (i) => i.sources.length * i.pages * 10;

export const fromIndeed = (j) => ({ source: 'indeed', title: j.position_name, company: j.company, location: j.location, salary: j.salary || null, url: j.url, posted: null, snippet: (j.description || '').slice(0, 280) });
export const fromLinkedin = (j) => ({ source: 'linkedin', title: j.job_title, company: j.company_name, location: j.location, salary: null, url: j.job_url, posted: j.days_since_listed ?? null, website: j.company_website || null, applicants: j.num_applicants || null });

export async function run(i, ctx) {
  const jobs = [];
  for (const src of i.sources) {
    const ep = src === 'indeed' ? 'jobsIndeed' : 'jobsLinkedin';
    let cursor = null;
    for (let p = 0; p < i.pages; p++) {
      const r = await ctx.step(ep, i.query, { extra: { ...(i.location ? { location: i.location } : {}), ...(cursor ? { cursor } : {}) }, label: `${src} p${p + 1}` });
      if (!r) break;
      const d = unwrap(r);
      jobs.push(...arr(d.jobs).map(src === 'indeed' ? fromIndeed : fromLinkedin));
      cursor = d.next_cursor;
      if (!cursor) break;
    }
  }
  const byCompany = new Map();
  for (const j of jobs) {
    if (!j.company) continue;
    const k = j.company.trim().toLowerCase();
    const c = byCompany.get(k) || { company: j.company, openings: 0, titles: [], sources: new Set(), website: null, locations: new Set() };
    c.openings++; c.titles.push(j.title); c.sources.add(j.source); if (j.website) c.website = j.website; if (j.location) c.locations.add(j.location);
    byCompany.set(k, c);
  }
  for (const j of jobs) await ctx.save('job', j.url || `${j.company}|${j.title}`, null, j);
  const companies = [...byCompany.values()].map((c) => ({ ...c, sources: [...c.sources], locations: [...c.locations], titles: [...new Set(c.titles)].slice(0, 6), score: clamp(25 + c.openings * 18 + (c.website ? 5 : 0)) }))
    .sort((a, b) => b.score - a.score);
  for (const c of companies) await ctx.save('company', c.company.toLowerCase(), c.score, c);
  return { jobs: jobs.length, companies: companies.length, topHirers: companies.slice(0, 5).map((c) => ({ company: c.company, openings: c.openings })) };
}
