# Decisión: M1 y M3 obligatorios en el alcance (2026-11-02)

## Decisión

M1 (servicio de alimentación) y M3 (control de equipos portátiles) forman parte **obligatoria del
alcance funcional del proyecto**. No son módulos retirados ni “posteriores opcionales”:

- ambos están en `mvp: true`;
- ambos están disponibles en el despliegue;
- M1 conserva su código y M3 deja de ser una hipótesis.

Siguen siendo **activables por centro** (`core: false`, `defaultEnabled: false`) porque dependen de
una operación física que no todos los centros prestan (cafetería/refrigerios y portería). Un centro
sin ese servicio no debe quedar bloqueado por un módulo que no puede operar. El superadmin los
activa desde «Centros»; la decisión queda auditada.

## Estado real

| Módulo | Implementado | Evidencia | Límite |
|---|---|---|---|
| M1 | Sí, código existente | Eventos, cupos, confirmación, entregas, consolidado y pruebas de M1 | Depende de la operación de cafetería; sigue apagado hasta que el centro lo active |
| M3 | Núcleo y kiosco: inventario, serial/propietario, cambio de propietario, préstamo, entrada/salida, visitantes, historial, reportes y cola offline | Migraciones 0032/0034, API NestJS, `EquipmentPage` con paneles de kiosco/visitantes/historial, **6/6** integración, 2 de cola y **E2E Chromium** de IndexedDB/offline/autenticación | Revisión jurídica de la retención de visitantes (180 días) sigue en la cola externa |

## Consecuencias documentales

- El alcance del proyecto es de **11 módulos**.
- La ponencia v2 mantiene su corte histórico de 9 módulos hasta que se regeneren las láminas,
  cifras y póster con el alcance de 11. No se debe afirmar que M3 está completo: está disponible
  su núcleo de inventario/préstamos.
- La matriz de trazabilidad marca M3 como parcial, no como terminado.
- La cola externa y la cola técnica se mantienen en `docs/sennova/04-cola-pendientes-externos.md`.
