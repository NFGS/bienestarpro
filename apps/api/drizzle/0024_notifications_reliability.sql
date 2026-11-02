-- Fiabilidad del hub de notificaciones — paquete D1a, hallazgos L2 y L7 (ADR-0004).
--
-- Problema (L2): la función `claim_pending_outbox` (0012) marcaba la fila del outbox como
-- `publicado` al RECLAMARLA, antes de que el relay encolara nada en BullMQ. Si el proceso moría
-- o `queue.add` fallaba, la fila quedaba «publicada» sin trabajos y nadie la reintentaba.
--
-- Solución: arrendamiento (lease) en vez de marca definitiva.
--   outbox.status: pendiente -> reclamado (con `claimed_until` y `claimed_by`) -> publicado.
--   Una fila `reclamado` cuyo arrendamiento venció vuelve a poder reclamarse; `publicado` solo se
--   marca DESPUÉS de encolar todas sus notificaciones y solo por la instancia que la sostiene.
--
-- 1) outbox: `claimed_until`, `claimed_by` (instancia del relay) e índice parcial de lo no
--    publicado (las filas `publicado` solo crecen; el reclamo no debe recorrerlas).
-- 2) notifications: columnas del despachador (`locked_until`, `locked_by`, `next_attempt_at`,
--    `retry_count`) para enviar FUERA de la transacción, reintentar con retroceso y reprogramar
--    los avisos diferidos con hora persistida (modo directo, sin Redis), e índice por `outbox_id`
--    (el relay lee las notificaciones de cada fila reclamada).
-- 3) Funciones SECURITY DEFINER (el relay corre sin contexto de centro y las tablas tienen RLS
--    FORCE; el propietario de la migración las ve porque es superusuario o BYPASSRLS, igual que
--    en 0012, 0020 y 0008/0009). Todas con `SET search_path = public, pg_temp` (SEG-21),
--    REVOKE a PUBLIC y GRANT EXECUTE solo al rol de aplicación (patrón de 0022):
--      claim_pending_outbox(limit, lease_seconds, owner, now, center_ids)   reclama con arrendamiento
--      mark_outbox_published(id, owner, now)                    publica solo si sigue siendo suya
--      release_outbox(owner, ids)                               libera lo que la instancia aún sostiene
--      list_due_notifications(limit, due_before, center_ids, stale_before)  notificaciones que ya tocan (sin PII)
--    El tiempo entra como parámetro (`p_now`, por defecto `now()`): en producción es la hora de la
--    base de datos; las pruebas pasan un reloj controlable. `p_center_ids` (por defecto NULL = todos
--    los centros, que es lo que hace el relay en producción) acota la pasada a unos centros: sirve a
--    las pruebas, que comparten base de datos y no deben reclamar el outbox de otro archivo.
--
-- Idempotente: aplicable limpia sobre una base ya migrada hasta 0023 y re-ejecutable sin error
-- (IF NOT EXISTS y DROP FUNCTION IF EXISTS). El esquema que describe es el de
-- meta/0024_snapshot.json (lo que genera Drizzle desde src/db/schema.ts); las funciones y los
-- permisos no forman parte del esquema de Drizzle.

ALTER TABLE "outbox" ADD COLUMN IF NOT EXISTS "claimed_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "outbox" ADD COLUMN IF NOT EXISTS "claimed_by" text;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "locked_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "locked_by" text;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "retry_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_outbox_idx" ON "notifications" USING btree ("outbox_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "outbox_unpublished_idx" ON "outbox" USING btree ("created_at") WHERE "outbox"."status" <> 'publicado';
--> statement-breakpoint

-- La firma antigua marcaba `publicado` al reclamar: se retira para que nadie pueda llamarla.
DROP FUNCTION IF EXISTS public.claim_pending_outbox(integer);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.claim_pending_outbox(
  p_limit integer DEFAULT 20,
  p_lease_seconds integer DEFAULT 60,
  p_owner text DEFAULT NULL,
  p_now timestamptz DEFAULT now(),
  p_center_ids uuid[] DEFAULT NULL
)
RETURNS SETOF public.outbox
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE outbox
     SET status = 'reclamado',
         claimed_until = p_now + make_interval(secs => p_lease_seconds),
         claimed_by = p_owner
   WHERE id IN (
     SELECT id FROM outbox
      WHERE (status = 'pendiente'
         OR (status = 'reclamado' AND (claimed_until IS NULL OR claimed_until <= p_now)))
        AND (p_center_ids IS NULL OR center_id = ANY (p_center_ids))
      ORDER BY created_at
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
   )
  RETURNING *;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.claim_pending_outbox(integer, integer, text, timestamptz, uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.claim_pending_outbox(integer, integer, text, timestamptz, uuid[]) TO bienestarpro_app;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.mark_outbox_published(
  p_id uuid,
  p_owner text,
  p_now timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH marked AS (
    UPDATE outbox
       SET status = 'publicado',
           published_at = p_now,
           claimed_until = NULL,
           claimed_by = NULL
     WHERE id = p_id
       AND status = 'reclamado'
       AND claimed_by IS NOT DISTINCT FROM p_owner
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM marked);
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.mark_outbox_published(uuid, text, timestamptz) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.mark_outbox_published(uuid, text, timestamptz) TO bienestarpro_app;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.release_outbox(
  p_owner text,
  p_ids uuid[] DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH released AS (
    UPDATE outbox
       SET status = 'pendiente',
           claimed_until = NULL,
           claimed_by = NULL
     WHERE p_owner IS NOT NULL
       AND status = 'reclamado'
       AND claimed_by = p_owner
       AND (p_ids IS NULL OR id = ANY (p_ids))
    RETURNING id
  )
  SELECT count(*)::integer FROM released;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.release_outbox(text, uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.release_outbox(text, uuid[]) TO bienestarpro_app;
--> statement-breakpoint

-- Notificaciones que ya tocan, de TODOS los centros, solo de filas de outbox ya publicadas:
--   * `pendiente` con `next_attempt_at` vencido (aviso diferido o reintento) o sin hora (disponible ya);
--   * `enviando` con el arrendamiento vencido (el proceso que enviaba murió).
-- `p_due_before` es «ahora» para las horas explícitas (`next_attempt_at`, `locked_until`).
-- `p_stale_before` (NULL por defecto) solo importa para las que no tienen hora: sin él están
-- disponibles ya (modo directo); con él solo cuentan las creadas antes de esa marca. El modo con cola
-- pasa la misma marca en ambos (ahora menos la espera de rescate) para recoger solo lo que lleva mucho
-- tiempo sin avanzar, es decir, un trabajo perdido en Redis.
-- Devuelve solo identificadores (sin datos personales). No bloquea ni marca: quien despacha
-- reclama cada notificación con su propio arrendamiento.
CREATE OR REPLACE FUNCTION public.list_due_notifications(
  p_limit integer DEFAULT 50,
  p_due_before timestamptz DEFAULT now(),
  p_center_ids uuid[] DEFAULT NULL,
  p_stale_before timestamptz DEFAULT NULL
)
RETURNS TABLE (id uuid, center_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT n.id, n.center_id
    FROM notifications n
    JOIN outbox o ON o.id = n.outbox_id
   WHERE o.status = 'publicado'
     AND (p_center_ids IS NULL OR n.center_id = ANY (p_center_ids))
     AND (
       (n.status = 'pendiente' AND (
          n.next_attempt_at <= p_due_before
          OR (n.next_attempt_at IS NULL AND (p_stale_before IS NULL OR n.created_at <= p_stale_before))
       ))
       OR (n.status = 'enviando' AND (n.locked_until IS NULL OR n.locked_until <= p_due_before))
     )
   ORDER BY COALESCE(n.next_attempt_at, n.created_at), n.created_at
   LIMIT p_limit;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.list_due_notifications(integer, timestamptz, uuid[], timestamptz) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.list_due_notifications(integer, timestamptz, uuid[], timestamptz) TO bienestarpro_app;
