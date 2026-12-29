import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SCRAPIER_API_KEY ||= 'test-key-not-real';
const { prisma } = await import('../src/db.js');
const { notify } = await import('../src/lib/notify.js');
const { getSettings } = await import('../src/lib/settings.js');

const TAG = `n${Date.now()}`;
test.after(async () => { await prisma.notification.deleteMany({ where: { title: { startsWith: TAG } } }); await prisma.$disconnect(); });

test('notify respects the Settings switch and the dedupe key', async () => {
  const n = getSettings().notify, keep = n.searchDone;
  try {
    n.searchDone = false;
    assert.equal(await notify('search', { title: `${TAG} off`, body: 'x' }), null, 'switched off: nothing created');
    n.searchDone = true;
    assert.ok(await notify('search', { title: `${TAG} on`, body: 'x' }));
  } finally { n.searchDone = keep; }
  assert.ok(await notify('alert', { title: `${TAG} a`, body: 'x', dedupeKey: TAG }));
  assert.equal(await notify('alert', { title: `${TAG} b`, body: 'x', dedupeKey: TAG }), null, 'same key is not raised twice');
});
