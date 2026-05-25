import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.user.findUnique({
    where: {
      email: 'admin@gaamsystems.com',
    },
  });

  if (existing) {
    console.log('SUPER_ADMIN ya existe');
    return;
  }

  const password = await bcrypt.hash('Gaam1998!', 10);

  await prisma.user.create({
    data: {
      email: 'admin@gaamsystems.com',
      name: 'GAAM SUPER ADMIN',
      password,
      role: Role.SUPER_ADMIN,
    },
  });

  console.log('SUPER_ADMIN creado');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
