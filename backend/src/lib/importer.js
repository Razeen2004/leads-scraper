import { cleanTag } from './tags.js';
import { createHash } from 'node:crypto';
import { prisma } from '../db.js';
import { readLeadCsv } from './csv.js';
import { domainOf, scoreLead } from './leads.js';

const MAX_BYTES = 40 * 1024 * 1024;
const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const placeIdOf = (r, domain) => 'imp:' + createHash('sha1').update(domain || digits(r.phone) || `${r.name}|${r.address}`.toLowerCase()).digest('hex').slice(0, 20);

// A website audit is only known when the CSV came from the harvest scripts, which carry a 0-100 weakness score and the
// reasons for it. Turning that into health lets Re-score treat imported leads like any other audited lead.
function auditFrom(r) {
  const weak = Number(r.score);
  if (!r.website || r.audited === 'n/a' || r.audited === 'failed' || !Number.isFinite(weak) || !r.reasons) return null;
  const health = Math.max(0, Math.min(100, Math.round(100 - weak)));
  return { health, seo: health, tech: health, failed: r.reasons.split(/;\s*/).filter(Boolean), issues: [], url: r.website, words: 0, at: new Date().toISOString(), source: 'import' };
}


// Imports CSV text (harvest output or the app's own export) into the active workspace.
// q: { filename, collectionId?, collectionName?, tag?, minScore?, limit? }. Throws an error with statusCode on bad input.
export async function importLeadsCsv(text, userId, q = {}) {
    const { rows, fields } = readLeadCsv(text);
    if (!fields.includes('name')) throw Object.assign(new Error('The CSV needs a header row with at least a "name" column'), { statusCode: 400 });

    let collection = null;
    if (q.collectionId) {
      collection = await prisma.collection.findUnique({ where: { id: q.collectionId } });
      if (!collection) throw Object.assign(new Error('Collection not found'), { statusCode: 404 });
    }

    // What this workspace already has, so a file imported twice (or overlapping another) adds nothing new.
    const have = await prisma.lead.findMany({ select: { id: true, placeId: true, domain: true, phone: true } });
    const byPlace = new Map(have.map((l) => [l.placeId, l.id]));
    const byDomain = new Map(have.filter((l) => l.domain).map((l) => [l.domain, l.id]));
    const byPhone = new Map(have.filter((l) => l.phone).map((l) => [digits(l.phone), l.id]));

    const fresh = [], matched = new Set();
    let skipped = 0, duplicates = 0;
    for (const r of rows) {
      if (!r.name) { skipped++; continue; }
      if (q.minScore && Number(r.score) < q.minScore) { skipped++; continue; }
      if (q.limit && fresh.length >= q.limit) break;
      const website = r.website && !/^https?:\/\//i.test(r.website) ? `https://${r.website}` : r.website;
      const domain = r.domain || domainOf(website);
      const placeId = placeIdOf(r, domain);
      const dupId = byPlace.get(placeId) || (domain && byDomain.get(domain)) || (r.phone && byPhone.get(digits(r.phone)));
      if (dupId) { duplicates++; matched.add(dupId); continue; }
      const audit = auditFrom({ ...r, website });
      const lead = { placeId, name: r.name, category: r.category || '', address: r.address || '', phone: r.phone || '', website: website || '', domain, email: (r.email || '').split(/[;\s]+/)[0] || '', rating: Number.isFinite(parseFloat(r.rating)) ? parseFloat(r.rating) : null, reviews: Number.isFinite(parseInt(r.reviews, 10)) ? parseInt(r.reviews, 10) : null };
      const { score, signals } = scoreLead(lead, audit);
      fresh.push({ ...lead, score, signals, ...(audit ? { audit } : {}), _note: r.reasons ? `Imported with these website issues: ${r.reasons}` : '' });
      byPlace.set(placeId, 'new'); if (domain) byDomain.set(domain, 'new'); if (r.phone) byPhone.set(digits(r.phone), 'new');
    }

    const tag = cleanTag(q.tag);
    const search = await prisma.search.create({ data: { userId: userId, name: `Import: ${q.filename}`, query: 'import', location: q.location || '', maxResults: 0, budget: 0, status: 'DONE', found: fresh.length, startedAt: new Date(), finishedAt: new Date() } });
    for (let i = 0; i < fresh.length; i += 1000) {
      await prisma.lead.createMany({ data: fresh.slice(i, i + 1000).map(({ _note, ...l }) => ({ ...l, searchId: search.id, tags: tag ? [tag] : [] })), skipDuplicates: true });
    }
    const created = await prisma.lead.findMany({ where: { searchId: search.id }, select: { id: true, placeId: true } });
    const noteOf = new Map(fresh.filter((l) => l._note).map((l) => [l.placeId, l._note]));
    const notes = created.filter((l) => noteOf.has(l.placeId)).map((l) => ({ leadId: l.id, userId: userId, body: noteOf.get(l.placeId) }));
    for (let i = 0; i < notes.length; i += 1000) await prisma.note.createMany({ data: notes.slice(i, i + 1000) });

    // Everything in the file ends up in the collection: the new leads and the ones that were already here.
    let addedToCollection = 0;
    if (!collection && q.collectionName) collection = await prisma.collection.create({ data: { userId: userId, name: q.collectionName, description: `Imported from ${q.filename}` } });
    if (collection) {
      const ids = [...created.map((l) => l.id), ...matched];
      for (let i = 0; i < ids.length; i += 1000) {
        const r = await prisma.collectionLead.createMany({ data: ids.slice(i, i + 1000).map((leadId) => ({ collectionId: collection.id, leadId })), skipDuplicates: true });
        addedToCollection += r.count;
      }
    }
    if (!fresh.length) await prisma.search.delete({ where: { id: search.id } });

    await prisma.activityLog.create({ data: { userId: userId, action: 'import.leads', target: collection?.id || '', meta: { file: q.filename, imported: created.length, duplicates, skipped, collection: collection?.name || null } } });
    return { imported: created.length, duplicates, skipped, rows: rows.length, addedToCollection, collection: collection ? { id: collection.id, name: collection.name } : null };
}
