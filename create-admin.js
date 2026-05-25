const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('123456', 10);

  const company = await prisma.company.create({
    data: {
      name: 'Mi Empresa',
    },
  });

  const user = await prisma.user.create({
    data: {
      email: 'admin@demo.com',
      name: 'Admin',
      password: passwordHash,
      role: Role.ADMIN,
      companyId: company.id,
    },
  });

  console.log('✅ Admin creado:', user);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
