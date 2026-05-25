/*
  Warnings:

  - Made the column `type` on table `Alert` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "Alert" ALTER COLUMN "type" SET NOT NULL;
