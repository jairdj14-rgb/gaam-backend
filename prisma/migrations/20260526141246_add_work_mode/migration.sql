-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('FIELD', 'OFFICE', 'HYBRID');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "workMode" "WorkMode" NOT NULL DEFAULT 'FIELD';
