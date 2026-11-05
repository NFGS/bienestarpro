-- SEG-15: los usuarios también quedan aislados por centro en PostgreSQL.
-- La conexión de identidad fija `app.users_scope=identity`; el resto de la aplicación solo
-- puede ver/editar usuarios cuando `app.centro_id` coincide con `users.center_id`.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "users_tenant_isolation" ON "users"
  FOR ALL
  USING (
    current_setting('app.users_scope', true) = 'identity'
    OR (
      center_id IS NOT NULL
      AND center_id::text = NULLIF(current_setting('app.centro_id', true), '')
    )
  )
  WITH CHECK (
    current_setting('app.users_scope', true) = 'identity'
    OR (
      center_id IS NOT NULL
      AND center_id::text = NULLIF(current_setting('app.centro_id', true), '')
    )
  );
