import bcrypt from 'bcryptjs';
import { prisma, rawPrisma } from '../db.js';
import { parse, z } from '../lib/http.js';
import { config } from '../config.js';

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

// Failed sign-ins per IP + email: 8 in 15 minutes locks that pair out for the rest of the window.
const fails = new Map();
const WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 8;

export default async function authRoutes(app) {
  app.post('/api/auth/login', async (req, reply) => {
    const { email, password } = parse(z.object({ email: z.string().email(), password: z.string().min(1) }), req.body);
    const key = `${req.ip}|${email.toLowerCase()}`;
    const f = fails.get(key);
    if (f && Date.now() - f.first < WINDOW_MS && f.n >= MAX_FAILS) return reply.code(429).send({ error: 'Too many failed attempts. Try again in a few minutes.' });
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // Same answer for unknown email and wrong password.
    if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
      const cur = fails.get(key);
      fails.set(key, cur && Date.now() - cur.first < WINDOW_MS ? { first: cur.first, n: cur.n + 1 } : { first: Date.now(), n: 1 });
      return reply.code(401).send({ error: 'Wrong email or password' });
    }
    fails.delete(key);
    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '7d' });
    reply.setCookie('token', token, { path: '/', httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, maxAge: 7 * 86400 });
    await prisma.activityLog.create({ data: { userId: user.id, action: 'auth.login' } });
    return { user: publicUser(user) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    reply.clearCookie('token', { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: app.auth }, async (req) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
    const ws = await rawPrisma.workspace.findUnique({ where: { id: req.user.ws }, select: { id: true, name: true } });
    return { user: publicUser(user), workspace: ws };
  });
}
