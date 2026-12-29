import { z } from 'zod';
import { arr, daysSince, clamp, unwrap } from './util.js';

// Advertising intelligence: what is this business running, where, and for how long.
// Four public ad libraries, 10 credits per page each. A long-running ad is a sign the advertiser is paying and it works.
// Meta gives dates as epoch seconds.
const epoch = (v) => (typeof v === 'number' ? new Date(v * 1000).toISOString().slice(0, 10) : v || null);
const PLATFORMS = { meta: 'adsMeta', google: 'adsGoogle', tiktok: 'adsTiktok', linkedin: 'adsLinkedin' };

export const input = z.object({
  advertiser: z.string().trim().min(2).max(200), // business name; for Google a domain works best
  domain: z.string().trim().max(200).optional(),
  platforms: z.array(z.enum(['meta', 'google', 'tiktok', 'linkedin'])).min(1).default(['meta', 'google']),
  country: z.string().trim().length(2).toUpperCase().default('US'),
});

export const estimate = (i) => i.platforms.length * 10;

const target = (p, i) => {
  if (p === 'meta') return `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${i.country}&q=${encodeURIComponent(i.advertiser)}&search_type=keyword_unordered`;
  if (p === 'google') return i.domain || i.advertiser;
  return i.advertiser;
};

// Each library returns different field names; normalise to one shape.
export function normalise(platform, page) {
  const d = page || {};
  if (platform === 'meta') return arr(d.ads).map((a) => ({ id: a.ad_archive_id || a.id, name: a.page_name, text: a.snapshot?.body?.text || a.ad_text || '', start: epoch(a.start_date), end: epoch(a.end_date), url: a.ad_library_url || a.url || null, format: a.snapshot?.display_format || null, active: a.is_active ?? null, landing: a.snapshot?.link_url || null, placements: a.publisher_platform || [] }));
  if (platform === 'google') return arr(d.ads).map((a) => ({ id: a.creativeId, name: a.advertiserName, text: '', start: a.firstShown || null, end: a.lastShown || null, url: a.adLibraryUrl || null, format: a.format || null, daysShown: a.numberOfDaysShown ?? null }));
  if (platform === 'tiktok') return arr(d.ads).map((a) => ({ id: a.ad_id || a.adId, name: a.advertiser_name || a.advertiserName, text: a.ad_title || a.adName || '', start: a.first_shown_date || null, end: a.last_shown_date || null, url: a.url || null, format: 'VIDEO', reach: a.estimated_audience || null, landing: a.external_url || null }));
  return arr(d.ads).map((a) => ({ id: a.adId, name: a.advertiserName, text: a.body || '', start: a.startDate || null, end: a.endDate || null, url: a.adLibraryUrl || null, format: a.format || null, reach: a.totalImpressions || null }));
}

export async function run(i, ctx) {
  const profile = { advertiser: i.advertiser, platforms: {} };
  for (const p of i.platforms) {
    const page = await ctx.step(PLATFORMS[p], target(p, i), { label: p });
    if (!page) { profile.platforms[p] = { ok: false }; continue; }
    const ads = normalise(p, unwrap(page));
    const running = ads.map((a) => a.daysShown ?? (a.start ? daysSince(a.start) : null)).filter((n) => n != null);
    const longest = running.length ? Math.max(...running) : null;
    profile.platforms[p] = { ok: true, ads: ads.length, longestRunningDays: longest, formats: [...new Set(ads.map((a) => a.format).filter(Boolean))] };
    for (const a of ads) {
      const days = a.daysShown ?? (a.start ? daysSince(a.start) : null);
      await ctx.save('ad', `${p}:${a.id || a.url || Math.random()}`, clamp(Math.min(days ?? 0, 180) / 1.8), { platform: p, ...a, daysRunning: days });
    }
  }
  const live = Object.entries(profile.platforms).filter(([, v]) => v.ok);
  const total = live.reduce((s, [, v]) => s + v.ads, 0);
  const longest = Math.max(0, ...live.map(([, v]) => v.longestRunningDays || 0));
  // Opportunity: an advertiser with few or no ads is a prospect for ad management; one running many long ads has proven spend.
  profile.totalAds = total;
  profile.verdict = total === 0 ? 'Not advertising on the checked platforms. Prospect for getting started.' : total < 5 ? 'Light advertiser. Room to scale.' : 'Active advertiser. Pitch optimisation and creative testing.';
  profile.opportunity = total === 0 ? 80 : total < 5 ? 65 : clamp(40 - Math.min(longest, 180) / 10);
  await ctx.save('ad_profile', i.advertiser.toLowerCase(), profile.opportunity, profile);
  return profile;
}
