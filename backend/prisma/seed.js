import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const email = (process.env.SEED_ADMIN_EMAIL || 'admin@scrapier.local').toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!password) throw new Error('Set SEED_ADMIN_PASSWORD in .env');

await prisma.user.upsert({
  where: { email },
  update: {},
  create: { email, name: 'Admin', role: 'ADMIN', passwordHash: await bcrypt.hash(password, 11) },
});
// Default safety net: 100,000 credits a day company-wide. Admin can change it in the app.
await prisma.creditLimit.upsert({
  where: { scope_subject: { scope: 'GLOBAL', subject: '*' } },
  update: {},
  create: { scope: 'GLOBAL', subject: '*', dailyCredits: 100000 },
});
console.log('Seeded admin user and default global limit.');
await prisma.$disconnect();
