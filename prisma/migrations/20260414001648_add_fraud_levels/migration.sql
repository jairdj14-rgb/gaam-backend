-- 1. Crear enum
CREATE TYPE "AlertType" AS ENUM (
  'ENTER',
  'EXIT',
  'INACTIVE',
  'FRAUD_MEDIUM',
  'FRAUD_HIGH',
  'FRAUD_EXTREME'
);

-- 2. Agregar columna temporal
ALTER TABLE "Alert" ADD COLUMN "type_new" "AlertType";

-- 3. Migrar datos existentes
UPDATE "Alert"
SET "type_new" =
  CASE
    WHEN "type" = 'ENTER' THEN 'ENTER'::"AlertType"
    WHEN "type" = 'EXIT' THEN 'EXIT'::"AlertType"
    WHEN "type" = 'INACTIVE' THEN 'INACTIVE'::"AlertType"
    ELSE 'FRAUD_HIGH'::"AlertType"
  END;

-- 4. Borrar columna vieja
ALTER TABLE "Alert" DROP COLUMN "type";

-- 5. Renombrar nueva columna
ALTER TABLE "Alert" RENAME COLUMN "type_new" TO "type";