-- SEG-15: bitácora aislada por centro; escritura solo por identidad.
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "audit_log_tenant_isolation" ON "audit_log"
  FOR ALL
  USING (
    current_setting('app.users_scope', true) = 'identity'
    OR center_id::text = NULLIF(current_setting('app.centro_id', true), '')
  )
  WITH CHECK (
    current_setting('app.users_scope', true) = 'identity'
    OR center_id::text = NULLIF(current_setting('app.centro_id', true), '')
  );
--> statement-breakpoint
-- Los centros son catálogo global de nombres; solo el superadmin los modifica.
ALTER TABLE "centers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "centers_read" ON "centers" FOR SELECT USING (true);
--> statement-breakpoint
CREATE POLICY "centers_write" ON "centers"
  FOR ALL
  USING (current_setting('app.users_scope', true) = 'identity')
  WITH CHECK (current_setting('app.users_scope', true) = 'identity');
