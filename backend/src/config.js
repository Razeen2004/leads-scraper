import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default('127.0.0.1'), // the container sets 0.0.0.0
  // Optional: where harvest output is written (a volume in Docker). Defaults to the harvester folder itself.
  HARVEST_OUT_DIR: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SCRAPIER_API_KEY: z.string().optional(),
  // Where the Python harvester lives and how to start it (the Harvest page runs it as a background process).
  HARVEST_DIR: z.string().optional(),
  PYTHON_BIN: z.string().default('python'), // 'python3' in the Docker image
  SCRAPIER_BASE_URL: z.string().default('https://api.scrapier.io/api/v2'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment:', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  process.exit(1);
}
export const config = parsed.data;
