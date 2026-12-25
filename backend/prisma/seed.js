// Seeds service categories and the default admin account.
// Admin credentials come from environment variables (ADMIN_EMAIL / ADMIN_PASSWORD) – never from source code.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const SERVICE_CATEGORIES = [
  'Web Development',
  'Mobile App Development',
  'UI/UX Design',
  'Digital Marketing',
  'SEO & Content',
  'Branding & Graphic Design',
  'Software Consulting',
  'Cloud & DevOps',
  'Data Analytics',
  'Maintenance & Support',
  'Other',
];

async function main() {
  for (const name of SERVICE_CATEGORIES) {
    await prisma.serviceCategory.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`Seeded ${SERVICE_CATEGORIES.length} service categories`);

  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Administrator';

  if (!email || !password) {
    console.warn('ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env – skipping admin creation.');
    return;
  }
  if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email} already exists – left unchanged`);
    return;
  }
  await prisma.user.create({ data: { name, email, role: 'ADMIN', passwordHash: await bcrypt.hash(password, 12) } });
  console.log(`Created admin user ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
