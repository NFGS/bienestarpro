-- Endurece lectura de centros: cada centro solo se lee con contexto propio;
-- la identidad conserva el catálogo global para administración y schedulers.
DROP POLICY IF EXISTS "centers_read" ON "centers";
--> statement-breakpoint
CREATE POLICY "centers_read" ON "centers"
  FOR SELECT
  USING (
    current_setting('app.users_scope', true) = 'identity'
    OR id::text = NULLIF(current_setting('app.centro_id', true), '')
  );
