// Small CSV reader: quoted fields, doubled quotes, commas and line breaks inside quotes, a leading BOM, CRLF or LF.
export function parseCsv(text) {
  const src = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

// Header names people actually use -> the field we store. Matching ignores case, spaces and punctuation.
const ALIASES = {
  name: ['name', 'business', 'businessname', 'company', 'companyname', 'title'],
  website: ['website', 'url', 'site', 'web', 'finalurl'],
  domain: ['domain'],
  phone: ['phone', 'telephone', 'tel', 'mobile', 'phonenumber'],
  email: ['email', 'emailaddress', 'mail'],
  address: ['address', 'fulladdress', 'location', 'street'],
  category: ['category', 'categories', 'type', 'tags', 'industry'],
  rating: ['rating', 'avgrating', 'stars'],
  reviews: ['reviews', 'totalreviews', 'reviewcount'],
  score: ['opportunityscore', 'score', 'leadscore'],
  reasons: ['reasons', 'issues', 'findings'],
  audited: ['audited'],
};
const norm = (h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, '');

// Returns { rows: [{name, website, ...}], fields: [matched field names] } from CSV text with a header row.
export function readLeadCsv(text) {
  const all = parseCsv(text);
  if (all.length < 2) return { rows: [], fields: [] };
  const index = {};
  all[0].forEach((h, i) => {
    const n = norm(h);
    for (const [field, names] of Object.entries(ALIASES)) if (index[field] === undefined && names.includes(n)) index[field] = i;
  });
  const rows = all.slice(1).map((r) => Object.fromEntries(Object.entries(index).map(([f, i]) => [f, (r[i] ?? '').trim()])));
  return { rows, fields: Object.keys(index) };
}
