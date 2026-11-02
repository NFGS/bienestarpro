-- Sesiones con renovación rotativa y cambio de contraseña obligatorio (ADR-0021) — paquete E,
-- hallazgos L5, SEG-11 (parte de sesión) y SEG-12.
--
-- 1) `refresh_tokens`: una fila por token de renovación emitido. Solo se guarda el SHA-256 del
--    token (32 bytes aleatorios en base64url que viajan en la cookie `httpOnly`); sin IP ni agente
--    de usuario (minimización, Ley 1581). Las filas se agrupan en familias (`family_id`, una por
--    inicio de sesión); cada renovación marca el token usado (`rotated_at`) e inserta su sucesor.
--    `totp_verified` y `shared_device` se heredan en cada rotación; `absolute_expires_at` es el
--    máximo de la familia. La purga borra las filas 30 días después de ese máximo.
-- 2) RLS ENABLE + FORCE con la política `app.auth_scope = 'sessions'`: sin ese ajuste, que solo fija
--    el servicio de sesiones (`auth/sessions.service.ts`, `set_config(..., true)` dentro de una
--    transacción), el rol de aplicación no ve ni escribe ninguna fila. Las comprobaciones y el
--    borrado en cascada de las claves foráneas no pasan por RLS (PostgreSQL), así que borrar un
--    usuario de prueba borra sus tokens.
-- 3) GRANT explícito al rol de aplicación (ya lo cubren los privilegios por defecto de 0005, pero así
--    la tabla no depende del nombre del rol propietario). DELETE lo usa la purga.
-- 4) users: `must_change_password` (la cuenta que crea un administrador nace con contraseña temporal)
--    y `password_changed_at` (último cambio hecho por la propia persona).
--
-- Idempotente: aplicable limpia sobre una base migrada hasta 0026 y re-ejecutable sin error (IF NOT
-- EXISTS y comprobaciones en pg_constraint). El esquema que describe es el de meta/0027_snapshot.json
-- (lo que genera Drizzle desde src/db/schema.ts); las líneas de RLS y GRANT no forman parte de él.

CREATE TABLE IF NOT EXISTS "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"totp_verified" boolean NOT NULL,
	"shared_device" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"rotated_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	CONSTRAINT "refresh_tokens_revoked_reason_valid" CHECK ("refresh_tokens"."revoked_reason" is null or "refresh_tokens"."revoked_reason" in ('logout', 'reuse_detected', 'password_changed', 'account_disabled', 'totp_reset'))
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp with time zone;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'refresh_tokens_user_id_users_id_fk'
       AND conrelid = 'public.refresh_tokens'::regclass
  ) THEN
    ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END
$$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash_unique" ON "refresh_tokens" USING btree ("token_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "refresh_tokens_family_idx" ON "refresh_tokens" USING btree ("family_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "refresh_tokens_user_idx" ON "refresh_tokens" USING btree ("user_id");
--> statement-breakpoint
ALTER TABLE "refresh_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "refresh_tokens" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "refresh_tokens_auth_scope" ON "refresh_tokens";
--> statement-breakpoint
CREATE POLICY "refresh_tokens_auth_scope" ON "refresh_tokens"
  USING (current_setting('app.auth_scope', true) = 'sessions')
  WITH CHECK (current_setting('app.auth_scope', true) = 'sessions');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "refresh_tokens" TO bienestarpro_app;
