-- Vínculo aprendiz↔cuenta, correo normalizado y consentimiento con titular o representante legal —
-- paquete D1b, hallazgos L4 y SEG-07 (Ley 1581 de 2012; ADR-0011 D1, D3 y D4).
--
-- Problema (L4): el vínculo entre el aprendiz (M9) y su cuenta era la igualdad de correos, pero
-- `learners.email` no se normalizaba y `users.email` sí: un aprendiz registrado con mayúsculas no veía
-- ni respondía encuestas, y dos aprendices con el mismo correo se confundían (`limit(1)`). Por eso
-- `enqueue` no podía saber a qué cuenta iba cada aviso y las preferencias y el horario silencioso no
-- se aplicaban en ningún envío real.
--
-- 1) learners: `user_id` (vínculo explícito; un usuario se vincula a lo sumo a un aprendiz, índice
--    único parcial) e `is_minor` (su consentimiento lo da el representante legal).
-- 2) learners.email NORMALIZADO (minúsculas, sin espacios; vacío = NULL) y ÚNICO POR CENTRO. El
--    relleno recorre los centros y fija `app.centro_id` en cada uno, como 0025: la tabla tiene RLS
--    FORCE y así funciona con cualquier rol propietario. Si tras normalizar quedan correos repetidos
--    dentro de un centro, la migración se DETIENE con un mensaje claro (sin datos personales) en vez
--    de descartar correos: corregir los duplicados es una decisión de quien administra el directorio.
-- 3) Relleno de `user_id` solo cuando el correo identifica de forma inequívoca a UNA cuenta del mismo
--    centro (y esa cuenta no está vinculada a otro aprendiz). `users` no tiene RLS.
-- 4) consents: `subject_type` (titular | representante_legal), `guardian_name`, `guardian_document`
--    y `evidence_ref` (referencia a la evidencia; el documento no se guarda aquí). La versión de la
--    política se valida en la API contra la lista de versiones conocidas (`common/consent.ts`).
-- 5) notifications: `recipient_learner_id` (para cancelar los avisos pendientes de un aprendiz al
--    revocar o al retirarse) y `status_reason` (motivo de `skipped`/`cancelled` o de una excepción).
--
-- Idempotente: aplicable limpia sobre una base migrada hasta 0025 y re-ejecutable sin error (IF NOT
-- EXISTS y comprobaciones en pg_constraint). El esquema que describe es el de meta/0026_snapshot.json
-- (lo que genera Drizzle desde src/db/schema.ts); los rellenos no forman parte del esquema de Drizzle.

ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "user_id" uuid;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "is_minor" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "subject_type" text DEFAULT 'titular' NOT NULL;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "guardian_name" text;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "guardian_document" text;
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN IF NOT EXISTS "evidence_ref" text;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "recipient_learner_id" uuid;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "status_reason" text;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'learners_user_id_users_id_fk'
       AND conrelid = 'public.learners'::regclass
  ) THEN
    ALTER TABLE "learners" ADD CONSTRAINT "learners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'notifications_recipient_learner_id_learners_id_fk'
       AND conrelid = 'public.notifications'::regclass
  ) THEN
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_learner_id_learners_id_fk" FOREIGN KEY ("recipient_learner_id") REFERENCES "public"."learners"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END
$$;
--> statement-breakpoint
-- Normalización de los correos existentes, centro por centro (RLS FORCE), y control de duplicados.
DO $$
DECLARE
  center record;
  repeated integer := 0;
BEGIN
  FOR center IN SELECT id FROM centers LOOP
    PERFORM set_config('app.centro_id', center.id::text, true);
    UPDATE learners
       SET email = nullif(lower(btrim(email)), '')
     WHERE center_id = center.id
       AND email IS NOT NULL
       AND email IS DISTINCT FROM nullif(lower(btrim(email)), '');
    repeated := repeated + (
      SELECT count(*)
        FROM (
          SELECT email
            FROM learners
           WHERE center_id = center.id
             AND email IS NOT NULL
           GROUP BY email
          HAVING count(*) > 1
        ) duplicated
    );
  END LOOP;
  -- Sin contexto de centro al terminar: el resto de la migración no hereda el último centro.
  PERFORM set_config('app.centro_id', '', true);
  IF repeated > 0 THEN
    RAISE EXCEPTION '0026: hay % correo(s) de aprendiz repetido(s) dentro de un mismo centro (sin distinguir mayúsculas ni espacios).', repeated
      USING HINT = 'Corrige o vacía los correos repetidos desde el directorio y vuelve a migrar. Para ubicarlos (con el contexto de cada centro): select center_id, lower(btrim(email)) as correo, count(*) from learners where email is not null group by 1, 2 having count(*) > 1;';
  END IF;
END
$$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "consents_learner_idx" ON "consents" USING btree ("learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learners_center_email_unique" ON "learners" USING btree ("center_id","email");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learners_user_id_unique" ON "learners" USING btree ("user_id") WHERE "learners"."user_id" is not null;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_recipient_learner_idx" ON "notifications" USING btree ("recipient_learner_id");
--> statement-breakpoint
-- Vínculo explícito donde el correo identifica de forma inequívoca a UNA cuenta del mismo centro.
DO $$
DECLARE
  center record;
BEGIN
  FOR center IN SELECT id FROM centers LOOP
    PERFORM set_config('app.centro_id', center.id::text, true);
    UPDATE learners l
       SET user_id = u.id
      FROM users u
     WHERE l.center_id = center.id
       AND l.user_id IS NULL
       AND l.email IS NOT NULL
       AND u.center_id = center.id
       AND lower(btrim(u.email)) = l.email
       AND (
         SELECT count(*)
           FROM users candidate
          WHERE candidate.center_id = center.id
            AND lower(btrim(candidate.email)) = l.email
       ) = 1
       AND NOT EXISTS (SELECT 1 FROM learners linked WHERE linked.user_id = u.id);
  END LOOP;
  PERFORM set_config('app.centro_id', '', true);
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'learners_email_normalized'
       AND conrelid = 'public.learners'::regclass
  ) THEN
    ALTER TABLE "learners" ADD CONSTRAINT "learners_email_normalized" CHECK ("learners"."email" is null or ("learners"."email" = lower(btrim("learners"."email")) and "learners"."email" <> ''));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'consents_subject_type_valid'
       AND conrelid = 'public.consents'::regclass
  ) THEN
    ALTER TABLE "consents" ADD CONSTRAINT "consents_subject_type_valid" CHECK ("consents"."subject_type" in ('titular', 'representante_legal'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'consents_guardian_required'
       AND conrelid = 'public.consents'::regclass
  ) THEN
    ALTER TABLE "consents" ADD CONSTRAINT "consents_guardian_required" CHECK ("consents"."subject_type" <> 'representante_legal' or ("consents"."guardian_name" is not null and "consents"."guardian_document" is not null));
  END IF;
END
$$;
