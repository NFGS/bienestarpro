-- Registro de módulos activables por centro (ADR-0019) — paquete C1a.
--
-- 1) `center_modules`: una fila por centro y módulo con el estado que eligió el superadmin.
--    Sin fila rige el valor por defecto del catálogo (src/center-modules/module-catalog.ts),
--    así que agregar un módulo nuevo no exige rellenar filas por centro. `config` queda
--    reservada y sin consumidor en el MVP.
-- 2) RLS ENABLE + FORCE por center_id con el patrón NULLIF de las migraciones 0006 en adelante:
--    sin contexto de centro no se lee ni se escribe nada (falla cerrado). El superadmin opera
--    sobre un centro con `withTenant(centroObjetivo)`; no hay suplantación de centro.
-- 3) GRANT explícito al rol de aplicación. Ya lo cubren los privilegios por defecto de 0005
--    (ALTER DEFAULT PRIVILEGES FOR ROLE bienestarpro), pero se declara aquí para que la
--    tabla no dependa del nombre del rol propietario. La API solo hace SELECT, INSERT y
--    UPDATE (alta o cambio de estado); DELETE se concede como en el resto de tablas del
--    centro porque la limpieza de las pruebas puede correr sin el rol propietario.
-- 4) `centers.code`: código corto, único y opcional (p. ej. «CCYT»); mayúsculas y dígitos,
--    de 2 a 12 caracteres. Varias filas pueden dejarlo en NULL.
--
-- Idempotente: se aplica sobre una base migrada hasta 0022 y también puede volver a
-- ejecutarse sin error (IF NOT EXISTS y comprobaciones en pg_constraint). El esquema que
-- describe esta migración es el de meta/0023_snapshot.json (lo que genera Drizzle desde
-- src/db/schema.ts); las líneas de RLS y GRANT no forman parte del esquema de Drizzle.

CREATE TABLE IF NOT EXISTS "center_modules" (
	"center_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "center_modules_center_id_module_key_pk" PRIMARY KEY("center_id","module_key")
);
--> statement-breakpoint
ALTER TABLE "centers" ADD COLUMN IF NOT EXISTS "code" text;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'center_modules_center_id_centers_id_fk'
       AND conrelid = 'public.center_modules'::regclass
  ) THEN
    ALTER TABLE "center_modules" ADD CONSTRAINT "center_modules_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'center_modules_updated_by_users_id_fk'
       AND conrelid = 'public.center_modules'::regclass
  ) THEN
    ALTER TABLE "center_modules" ADD CONSTRAINT "center_modules_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'centers_code_unique'
       AND conrelid = 'public.centers'::regclass
  ) THEN
    ALTER TABLE "centers" ADD CONSTRAINT "centers_code_unique" UNIQUE("code");
  END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'centers_code_format'
       AND conrelid = 'public.centers'::regclass
  ) THEN
    ALTER TABLE "centers" ADD CONSTRAINT "centers_code_format" CHECK ("centers"."code" ~ '^[A-Z0-9]{2,12}$');
  END IF;
END
$$;
--> statement-breakpoint
ALTER TABLE "center_modules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "center_modules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "center_modules_tenant_isolation" ON "center_modules";
--> statement-breakpoint
CREATE POLICY "center_modules_tenant_isolation" ON "center_modules"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "center_modules" TO bienestarpro_app;
