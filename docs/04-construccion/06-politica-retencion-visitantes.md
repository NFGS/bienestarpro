# Política de retención de visitantes (M3)

**Estado:** política técnica v1.0; pendiente de aprobación jurídica (cola E8).

## Regla

- Los visitantes se conservan **180 días** desde su registro por defecto
  (`VISITOR_RETENTION_DAYS`, entero ≥ 30).
- La purga es explícita y auditada mediante `DELETE /api/equipment/visitors/expired`; además un planificador diario la ejecuta en los centros con M3 activo (`VISITORS_RETENTION_SCHEDULER_ENABLED=false` la desactiva).
- Solo coordinación/superadmin/portería pueden ejecutarla.
- La purga no toca equipos, estancias ni historial de portería.
- En producción debe programarse como tarea operativa diaria y registrarse su ejecución.

## Límites

- La política definitiva de retención y el borrado por solicitud del titular dependen de la
  revisión jurídica (Ley 1581), todavía en la cola externa.
- El sistema no guarda documentos de identidad de visitantes en auditoría; solo el conteo de la
  purga. El nombre y documento viven en `visitors` hasta la purga.
- La operación offline conserva las entradas en IndexedDB hasta sincronizarlas; al cerrar sesión
  se limpian con `registerSignOutCleaner`.
