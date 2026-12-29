// Tags are short lowercase labels ("chicago-dental"). A task stamps one on every lead it finds; later tasks can target it.
export const cleanTag = (t) => {
  const s = String(t ?? '').trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || null;
};
