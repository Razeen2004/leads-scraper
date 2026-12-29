// When does a task run next? sched = { freq: 'ONCE'|'DAILY'|'WEEKLY'|'MONTHLY', days: [0..6] (Sunday = 0), time: 'HH:MM' }.
// Times are the server's local time.
export function nextRun(sched, after = new Date()) {
  const [h, m] = String(sched.time || '09:00').split(':').map(Number);
  const at = (d) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
  const days = sched.days?.length ? sched.days : [1];
  for (let i = 0; i < 400; i++) {
    const d = new Date(after); d.setDate(d.getDate() + i);
    const c = at(d);
    if (c <= after) continue;
    if (sched.freq === 'ONCE' || sched.freq === 'DAILY') return c;
    if (sched.freq === 'WEEKLY' && days.includes(c.getDay())) return c;
    if (sched.freq === 'MONTHLY' && c.getDate() === 1) return c;
  }
  return null;
}
