import { countryName } from './countries.jsx';
// Maps a lead from the API into the row shape the Lead Generation screen and its drawer expect.
const STATUS = { NEW: 'New', QUALIFIED: 'Qualified', CONTACTED: 'Contacted', WON: 'Qualified', LOST: 'New' };

function suggestService(lead) {
  if (!lead.domain) return 'Website Build';
  const h = lead.audit?.health;
  if (typeof h === 'number' && h < 60) return 'Website Redesign';
  return 'Website Performance';
}

export function toRow(l) {
  // Scrapier addresses have no commas ("2101 Crawford St Ste 103 Houston Texas 77002 US"), so the city comes
  // from the search location and the country from the last word of the address.
  let city = (l.search?.location || '').split(',')[0].trim();
  const last = (l.address || '').trim().split(/\s+/).pop() || '';
  let country = /^[A-Z]{2}$/.test(last) ? countryName(last === 'UK' ? 'GB' : last) : '';
  // Imported leads (CSV) carry comma-separated addresses ("…, Dubai, United Arab Emirates") and no search location.
  if (!city && (l.address || '').includes(',')) {
    const parts = l.address.split(',').map((x) => x.trim()).filter(Boolean);
    const tail = parts[parts.length - 1] || '';
    if (!country && tail && tail.length <= 28 && !/\d/.test(tail)) country = tail;
    const c = parts[parts.length - (country === tail ? 2 : 1)] || '';
    if (c && !/\d/.test(c)) city = c.replace(/\s*[-–].*$/, '');
  }
  const audit = l.audit || null;
  const service = suggestService(l);
  return {
    id: l.id, name: l.name, domain: l.domain || 'No website', hasSite: !!l.domain, city, country,
    industry: (l.category || '').split(';')[0] || '—',
    health: audit && typeof audit.health === 'number' ? audit.health : null,
    ad: 'Not checked', adSub: 'ads module', adOn: 0,
    score: l.score, service, status: STATUS[l.status] || 'New', size: '—',
    email: l.email || '—', phone: l.phone || '—', https: '—',
    asg: l.assignedTo?.name || 'Unassigned',
    factors: (l.signals || []).map((s) => [s.label, s.points]),
    services: [[service, l.domain ? 'Based on the website audit and listing data.' : 'The business has no website of its own.']],
    scores: audit ? [['Website health', audit.health ?? 0]] : [],
    issues: audit ? [...(audit.failed || []).map((f) => ['Warning', `${f} missing`, 'Found by the website audit.']), ...(audit.issues || []).map((i) => ['Improvement', i, 'Found by the website audit.'])] : [],
    ads: [],
    history: [[`Discovered · ${new Date(l.createdAt).toLocaleDateString()}`, '']],
    website: l.website, rating: l.rating, reviews: l.reviews,
  };
}
