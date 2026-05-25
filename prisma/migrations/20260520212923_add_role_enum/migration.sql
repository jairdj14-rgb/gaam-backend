-- CreateEnum
CREATE TYPE "Role" AS ENUM (
  'SUPER_ADMIN',
  'ADMIN',
  'SUPERVISOR',
  'USER'
);

-- AlterTable
ALTER TABLE "User"
ALTER COLUMN "role"
TYPE "Role"
USING ("role"::text::"Role");