import { prisma } from '../db.js';
import { notify } from './notify.js';
import { scrapierCall, BudgetExceeded, ApiFatal } from '../scrapier/client.js';
import { placeToLead, isPitchable, scoreLead } from './leads.js';

const cancelled = new Set();
export const cancelSearch = (id) => cancelled.add(id);

export const PAGE_SIZE = 20; // Google Maps returns 20 places per page
export const PAGE_COST = 10;
export const estimateCredits = (maxResults) => Math.ceil(maxResults / PAGE_SIZE) * PAGE_COST;

// Runs in the background after POST /api/searches responds. Pages through Google Maps results until
// maxResults, the search budget, or the monthly limits stop it. Stopping on a budget is a normal finish.
export async function runSearch(searchId) {
  const search = await prisma.search.findUnique({ where: { id: searchId } });
  if (!search) return;
  await prisma.search.update({ where: { id: searchId }, data: { status: 'RUNNING', startedAt: new Date() } });
  let found = 0;
  let note = null;
  let status = 'DONE';
  try {
    let cursor = null;
    const q = `${search.query} in ${search.location}`;
    while (found < search.maxResults) {
      if (cancelled.has(searchId)) { status = 'CANCELLED'; break; }
      const data = await scrapierCall('maps', q, {
        userId: search.userId, search, extra: { location: search.location, ...(cursor ? { cursor } : {}) },
      });
      const d = data?.data || {};
      const rows = (d.places || []).map(placeToLead).filter(isPitchable);
      for (const r of rows) {
        if (found >= search.maxResults) break;
        const { score, signals } = scoreLead(r);
        const res = await prisma.lead.createMany({ data: [{ ...r, searchId, score, signals, tags: search.tag ? [search.tag] : [] }], skipDuplicates: true });
        found += res.count;
      }
      await prisma.search.update({ where: { id: searchId }, data: { found } });
      cursor = d.next_cursor;
      if (!cursor) break;
    }
  } catch (e) {
    if (e instanceof BudgetExceeded) note = `Stopped: ${e.message}`;
    else if (e instanceof ApiFatal) { status = 'FAILED'; note = e.message; }
    else { status = 'FAILED'; note = `Unexpected error: ${e.message}`; }
  } finally {
    cancelled.delete(searchId);
    await prisma.search.update({ where: { id: searchId }, data: { status, error: note, found, finishedAt: new Date() } });
    await prisma.activityLog.create({ data: { userId: search.userId, action: `search.${status.toLowerCase()}`, target: searchId, meta: { found, note } } });
    if (status !== 'CANCELLED') await notify('search', { title: status === 'FAILED' ? 'Search failed' : 'Search finished', body: status === 'FAILED' ? `${search.query} · ${search.location} stopped: ${note}` : `${search.query} · ${search.location} found ${found} businesses.`, href: '/leads', cta: 'View results', userId: search.userId });
  }
}

// Searches left RUNNING/QUEUED by a restart can never finish, so mark them failed on boot.
export async function failStaleSearches() {
  await prisma.search.updateMany({
    where: { status: { in: ['RUNNING', 'QUEUED'] } },
    data: { status: 'FAILED', error: 'Server restarted while this search was running', finishedAt: new Date() },
  });
}
