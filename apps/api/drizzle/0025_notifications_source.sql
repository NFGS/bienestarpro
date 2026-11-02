-- M2 deja de depender de M1: origen general de cada aviso — paquete D1a, tarea 7 (hallazgo L2).
--
-- `notifications.event_id` ataba el estado de los avisos a los eventos de refrigerios (M1, módulo
-- opcional). Para consultar los avisos de una publicación, una encuesta o una reunión sin pasar por
-- M1, cada notificación guarda su origen general:
--   source_type: event | publication | survey | meeting   (texto; sin CHECK para no frenar módulos nuevos)
--   source_id:   id del recurso de origen                  (uuid; sin clave foránea: apunta a tablas
--                                                           de módulos distintos y opcionales)
-- `event_id` se CONSERVA por compatibilidad (clave foránea y consultas existentes).
--
-- Relleno: las filas con `event_id` pasan a `source_type = 'event'`, `source_id = event_id`. La tabla
-- tiene RLS FORCE, así que el relleno recorre los centros y fija `app.centro_id` en cada uno: funciona
-- con cualquier rol propietario (superusuario, BYPASSRLS o ninguno de los dos) y no toca otra cosa.
--
-- Idempotente: aplicable limpia sobre una base ya migrada hasta 0024 y re-ejecutable sin error
-- (IF NOT EXISTS; el relleno solo toca las filas que aún no tienen origen). El esquema que describe es
-- el de meta/0025_snapshot.json; el relleno no forma parte del esquema de Drizzle.

ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "source_type" text;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "source_id" uuid;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_source_idx" ON "notifications" USING btree ("source_type","source_id");
--> statement-breakpoint
DO $$
DECLARE
  center record;
BEGIN
  FOR center IN SELECT id FROM centers LOOP
    PERFORM set_config('app.centro_id', center.id::text, true);
    UPDATE notifications
       SET source_type = 'event',
           source_id = event_id
     WHERE center_id = center.id
       AND event_id IS NOT NULL
       AND source_type IS NULL;
  END LOOP;
  -- Sin contexto de centro al terminar: el resto de la migración no hereda el último centro.
  PERFORM set_config('app.centro_id', '', true);
END
$$;
