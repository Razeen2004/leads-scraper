import { prisma } from '../db.js';
import { getSettings } from './settings.js';
import { dayStart, spentToday } from '../scrapier/budget.js';

// Which Settings > Notifications switch controls each kind of event.
const PREF = { search: 'searchDone', task: 'taskFailed', alert: 'creditAlert', team: 'memberJoined' };

// Creates a notification unless its switch is off. Never throws: a failed notification must not break the job that caused it.
export async function notify(kind, { title, body, href = '', cta = '', userId = null, adminOnly = false, dedupeKey = null }) {
  try {
    if (PREF[kind] && getSettings().notify[PREF[kind]] === false) return null;
    return await prisma.notification.create({ data: { kind, title, body, href, cta, userId, adminOnly, dedupeKey } });
  } catch (e) {
    if (e.code === 'P2002') return null; // same dedupeKey already raised
    return null;
  }
}

// One alert per day at 80% and at 100% of the global daily credit limit.
export async function checkCreditAlerts() {
  const limit = await prisma.creditLimit.findUnique({ where: { scope_subject: { scope: 'GLOBAL', subject: '*' } } });
  if (!limit?.dailyCredits) return;
  const used = await spentToday();
  const pct = used / limit.dailyCredits;
  const month = dayStart().toISOString().slice(0, 10);
  for (const [level, at] of [[100, 1], [80, 0.8]]) {
    if (pct >= at) {
      await notify('alert', { title: level === 100 ? 'Daily credit limit reached' : 'Credit alert', body: `${used.toLocaleString('en-US')} of ${limit.dailyCredits.toLocaleString('en-US')} credits are used today (${Math.round(pct * 100)}%).`, href: '/usage', cta: 'View usage', adminOnly: true, dedupeKey: `credit${level}:${month}` });
      break;
    }
  }
}
