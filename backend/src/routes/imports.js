import { parse, z, requireRole } from '../lib/http.js';
import { importLeadsCsv } from '../lib/importer.js';

const MAX_BYTES = 40 * 1024 * 1024;

export default async function importRoutes(app) {
  // The CSV text itself is the request body (text/csv), so a 15,000-row harvest file needs no multipart handling.
  app.addContentTypeParser('text/csv', { parseAs: 'string', bodyLimit: MAX_BYTES }, (req, body, done) => done(null, body));

  app.post('/api/import/leads', { bodyLimit: MAX_BYTES, preHandler: [app.auth, requireRole('ADMIN', 'MANAGER', 'ANALYST')] }, async (req, reply) => {
    const q = parse(z.object({ filename: z.string().trim().max(200).default('leads.csv'), collectionId: z.string().optional(), collectionName: z.string().trim().max(120).optional(), tag: z.string().trim().max(40).optional(), minScore: z.coerce.number().int().min(0).max(100).default(0), limit: z.coerce.number().int().min(1).max(100000).optional() }), req.query);
    if (typeof req.body !== 'string' || !req.body.trim()) return reply.code(400).send({ error: 'Send the CSV file as the request body (Content-Type: text/csv)' });
    return reply.code(201).send(await importLeadsCsv(req.body, req.user.sub, q));
  });
}
