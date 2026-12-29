// The Scrapier API key can be set from the dashboard instead of the server's environment.
// It is stored encrypted (AES-256-GCM, key derived from JWT_SECRET) in the Setting table and never sent back to the browser.
import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { config } from '../config.js';

const KEY = () => crypto.scryptSync(config.JWT_SECRET, 'scrapier-secrets-v1', 32);
let cached; // undefined = not loaded; null = none saved

function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function open(box) {
  const d = crypto.createDecipheriv('aes-256-gcm', KEY(), Buffer.from(box.iv, 'base64'));
  d.setAuthTag(Buffer.from(box.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8');
}

async function loadSaved() {
  if (cached !== undefined) return cached;
  const row = await prisma.setting.findUnique({ where: { key: 'secrets' } });
  try { cached = row?.value?.scrapierKey ? open(row.value.scrapierKey) : null; } catch { cached = null; } // unreadable (JWT_SECRET changed): treat as not set
  return cached;
}

// The key every Scrapier call uses: the one saved in the dashboard wins, then the server environment.
export async function getScrapierKey() { return (await loadSaved()) || config.SCRAPIER_API_KEY || null; }

export async function keyStatus() {
  const saved = await loadSaved();
  const key = saved || config.SCRAPIER_API_KEY || null;
  return { set: !!key, source: saved ? 'dashboard' : config.SCRAPIER_API_KEY ? 'environment' : 'none', hint: key ? `••••${key.slice(-4)}` : null };
}

export async function saveScrapierKey(key) {
  const row = await prisma.setting.findUnique({ where: { key: 'secrets' } });
  const value = { ...(row?.value || {}) };
  if (key) value.scrapierKey = seal(key); else delete value.scrapierKey;
  await prisma.setting.upsert({ where: { key: 'secrets' }, create: { key: 'secrets', value }, update: { value } });
  cached = key || null;
}
