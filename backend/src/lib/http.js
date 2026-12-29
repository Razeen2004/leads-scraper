import { z } from 'zod';

// Parse request data with Zod; a bad request becomes a 400 with readable issues.
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    const err = new Error(first ? `Invalid ${first.path.join('.') || 'request'}: ${first.message}` : 'Invalid request');
    err.statusCode = 400;
    err.issues = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw err;
  }
  return r.data;
}
export { z };

export const requireRole = (...roles) => async (req, reply) => {
  if (!roles.includes(req.user.role)) return reply.code(403).send({ error: 'Your role cannot do this' });
};
