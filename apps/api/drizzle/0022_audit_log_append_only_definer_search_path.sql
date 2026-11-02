-- Bitácora de solo inserción y search_path fijo en las funciones SECURITY DEFINER.
-- Paquete S2b — hallazgos SEG-09 / L9 (bitácora) y SEG-21 (search_path).
--
-- 1) audit_log es solo de inserción para el rol de aplicación (SEG-09, L9).
--    La API solo necesita INSERT y SELECT sobre la bitácora (RF-04). Con UPDATE,
--    DELETE o TRUNCATE concedidos, una inyección SQL o un error de la aplicación
--    podría borrar o reescribir el rastro de accesos a datos sensibles (p. ej.
--    la lectura de contactos de emergencia). TRUNCATE nunca se concedió (0005 solo
--    da SELECT, INSERT, UPDATE y DELETE); se revoca igual para dejar la intención
--    explícita y proteger ante cambios futuros de privilegios por defecto.
--    Mantenimiento (archivado, depuración por retención): lo hace el rol
--    propietario con MIGRATIONS_DATABASE_URL, nunca la API.
--    Las tablas creadas después heredan los privilegios por defecto de 0005; esta
--    revocación solo afecta a audit_log.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.audit_log FROM bienestarpro_app;
--> statement-breakpoint

-- 2) search_path fijo SIN dejar pg_temp al inicio (SEG-21).
--    Las tres funciones SECURITY DEFINER (corren con los privilegios del
--    propietario) fijaban `search_path = public`. Si pg_temp no aparece en la
--    lista, PostgreSQL lo busca PRIMERO para relaciones y tipos: un rol con
--    permiso TEMP podría crear, por ejemplo, una tabla temporal `outbox` o
--    `event_participants` y hacer que la función opere sobre ella. Con pg_temp al
--    final, solo se usa cuando el objeto no existe en public.
--    Funciones afectadas (definidas en 0008/0009, 0012 y 0020):
--      confirm_event_participation(uuid, boolean)   0008, redefinida en 0009
--      claim_pending_outbox(integer)                0012
--      claim_due_meeting_reminders(integer)         0020
--    ALTER FUNCTION cambia solo la configuración: el cuerpo y los permisos
--    (REVOKE ALL FROM PUBLIC, GRANT EXECUTE al rol de aplicación) no se tocan.
--    Se repite SECURITY DEFINER para que el archivo documente el propósito.
ALTER FUNCTION public.confirm_event_participation(uuid, boolean)
  SECURITY DEFINER
  SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER FUNCTION public.claim_pending_outbox(integer)
  SECURITY DEFINER
  SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER FUNCTION public.claim_due_meeting_reminders(integer)
  SECURITY DEFINER
  SET search_path = public, pg_temp;
