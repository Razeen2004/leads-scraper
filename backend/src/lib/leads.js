import { buildAudit } from './audit.js';
import { getSettings } from './settings.js';
// Turning Scrapier results into scored leads. Plain rules, easy to read and tune.
const SOCIAL = /(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|yelp|yellowpages|mapquest|bbb|manta|thomasnet|google|business\.site|wixsite|godaddysites|weebly)\.(com|org|site|net)$/;
export const BIG_REVIEWS = 500; // 500+ reviews = consumer-facing or large, not a realistic small-business pitch

export function domainOf(url) {
  if (!url) return '';
  try {
    return new URL(url.includes('//') ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch { return ''; }
}

export function placeToLead(p) {
  let website = p.website || '';
  if (website.includes('google.')) website = '';
  const domain = domainOf(website);
  return {
    placeId: p.place_id || `${p.name}|${p.full_address}`.toLowerCase(),
    name: p.name,
    category: (p.tags || []).join('; '),
    address: p.full_address || '',
    phone: p.phone || '',
    website,
    domain,
    rating: typeof p.avg_rating === 'number' ? p.avg_rating : null,
    reviews: typeof p.total_reviews === 'number' ? p.total_reviews : null,
  };
}

export function isPitchable(lead) {
  return !!lead.name && !(lead.reviews != null && lead.reviews >= BIG_REVIEWS);
}

export function tierOf(score) {
  return score >= getSettings().scoring.threshold ? 'High' : score >= 40 ? 'Medium' : 'Low';
}

// Each signal earns a share of its group's weight (from Settings, out of 100):
//   website: no website of its own = full weight, otherwise the weakness of the audited site (100 - health)
//   demand:  20+ reviews = 60% of the weight, a rating under 4 = 40%
//   contact: a listed phone = half the weight, a found email = half
export function scoreLead(lead, audit) {
  const w = getSettings().scoring;
  const signals = [];
  let score = 0;
  const add = (label, points) => { if (points > 0) { score += points; signals.push({ label, points }); } };
  const noSite = !lead.domain || SOCIAL.test(lead.domain);
  if (noSite) add('No website of its own', w.website);
  else if (audit && typeof audit.health === 'number') add(`Low website health (${audit.health})`, Math.round(((100 - audit.health) / 100) * w.website));
  if (lead.reviews != null && lead.reviews >= 20) add('Active local demand', Math.round(w.demand * 0.6));
  if (lead.rating != null && lead.rating < 4) add('Below-average rating', Math.round(w.demand * 0.4));
  if (lead.phone) add('Phone listed', Math.round(w.contact * 0.5));
  if (lead.email) add('Email found', Math.round(w.contact * 0.5));
  return { score: Math.min(100, score), signals };
}

// Lead drawer summary of an audit: the same scores the Website Auditor uses, so the two screens agree.
export function summariseAudit(data) {
  const a = buildAudit(data?.data?.pages?.[0]);
  if (!a) return null;
  return {
    health: a.health, seo: a.seo, tech: a.tech,
    failed: a.issues.filter((i) => i.severity !== 'Improvement').map((i) => i.title),
    issues: a.issues.filter((i) => i.severity === 'Improvement').map((i) => i.title),
    url: a.finalUrl, words: a.words, at: new Date().toISOString(),
  };
}
