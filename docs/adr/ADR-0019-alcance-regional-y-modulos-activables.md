# ADR-0019: Alcance regional y módulos activables por centro

- **Estado:** Aceptada (decisión del autor, 2026-10-30; pendiente de validar con el líder del Semillero E-QUID y el área de Bienestar)
- **Fecha:** 2026-10-30
- **Decisores:** Nelson Fabián Gallego Sánchez (semillerista, autor del proyecto). Validación pendiente: líder del Semillero E-QUID y área de Bienestar al Aprendiz.
- **Ámbito:** alcance del **producto** (qué módulos existen, para qué centros y cómo se activan) y el mecanismo técnico que lo sostiene. No cambia el alcance de la **investigación**: el caso de estudio y el piloto siguen siendo el Centro de Comercio y Turismo (CCYT).
- **Reemplaza parcialmente a:** [ADR-0018](./ADR-0018-alcance-cierre-modulos-y-conservacion-codigo.md). M1 y M3 vuelven al alcance del producto como módulos opcionales. Siguen vigentes de ADR-0018: la ponencia muestra nueve módulos, la IA Local (M11) pertenece al MVP, el semillero se llama E-QUID y el software de M1 no se borra.
- **Relacionados:** [ADR-0003](./ADR-0003-postgresql-rls-multi-tenant.md) (RLS por centro) · [ADR-0013](./ADR-0013-alcance-piloto-orden-construccion.md) (alcance del piloto y orden de construcción) · [ADR-0016](./ADR-0016-orm-drizzle-migraciones-sql.md) (Drizzle y migraciones SQL) · [ADR-0018](./ADR-0018-alcance-cierre-modulos-y-conservacion-codigo.md) (retiro documental de M1 y M3) · [ADR-0020](./ADR-0020-topologia-de-despliegue-de-referencia.md) (topología de despliegue) · [ADR-0009](./ADR-0009-ia-local-y-rag.md) (IA local y RAG, propuesta) · RF-03/CU-03 · RF-04/CU-04 · RNF-01, RNF-03, RNF-07 · `SPEC.md` v0.4

## Contexto y problema

ADR-0018 (2026-10-27) retiró del alcance documental el servicio de alimentación (M1) y el control de equipos portátiles (M3) y fijó el alcance del producto en nueve módulos (los que hoy son el MVP). Esa decisión respondía a un hecho concreto: el área de Bienestar del CCYT mantiene esos procesos por sus propias vías.

El 2026-10-30 el autor tomó dos decisiones de alcance que ADR-0018 no contemplaba:

1. **El producto pasa de un centro a toda la Regional Quindío.** Un solo despliegue multi-centro sirve a varios centros de formación. El supuesto de trabajo es de tres centros; la lista se confirma con la Regional.
2. **El producto tiene once módulos.** La ponencia (GC-F-004 v3) muestra nueve por decisión estratégica de presentación: M1 y M3 no aparecen en ella. El MVP coincide con esos nueve. M1 y M3 son módulos opcionales posteriores al MVP.

No hay evidencia documentada de que otro centro necesite M1 o M3. Se conserva la posibilidad sin imponerla: un centro que no los usa no los ve.

Estado del código al 2026-10-30:

- **M1 existe.** Está en `apps/api/src/events` y en las páginas `EventsPage`, `EventDetailPage` y `DeliveryPage`, con pruebas. Pero `AppModule` lo carga siempre y expone un endpoint público de confirmación. La auditoría de seguridad del mismo día (hallazgo [SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)) detectó que esa confirmación puede pisar el estado `entregado` y que `deliveries` no es único por participante. Un módulo fuera de alcance que está siempre cargado es superficie de ataque sin dueño.
- **M3 no existe.** No hay código; sus requisitos (RF-49 a RF-57) están por confirmar en el ERS v0.3, redactado a partir de este ADR. En la SPEC v0.2 era el registro de ingreso y salida de equipos portátiles en modo kiosco, con visitantes y reportes, rol Vigilante/Portería, TOTP obligatorio y PWA offline-first. Falta el diagnóstico de portería.
- **El multi-centro ya existe en los datos.** ADR-0003 decidió RLS por centro; el esquema usa la columna `center_id`, las políticas se aplican con FORCE y el contexto `app.centro_id` se fija por transacción con `withTenant`. Falta un lugar donde registrar qué módulos usa cada centro. La tabla `centers` solo tiene `id`, `name`, `region` y `created_at`, y RF-03 (administrar centros) tiene API y pruebas pero ninguna pantalla.
- Los roles `cafeteria` y `porteria` ya existen en `APP_ROLES` y hoy se pueden asignar en cualquier centro.

Restricciones:

- Equipo de una persona (con posible vinculación de uno o dos semilleristas, ADR-0013 D5) y sin presupuesto de infraestructura: no se pueden operar varias instancias.
- Usuarios con baja alfabetización digital (RNF-01): cada centro debe ver solo lo que usa.
- Ley 1581 de 2012 y aislamiento entre centros (RNF-03, RNF-07): un centro no puede ver ni afectar los datos de otro, y un módulo con datos sensibles no puede activarse por accidente.
- ADR-0013 D4 exige documentar todo cambio de alcance antes de implementarlo. Este ADR cumple esa regla.
- Prioridad de construcción fijada por el autor: primero los cimientos de seguridad y el registro de módulos, luego M11 IA Local. M5 Informes completa el MVP. M1 y M3 van después del MVP.

Problema: ¿cómo servir a varios centros con módulos distintos desde una sola base de código y una sola base de datos, sin exponer los módulos que un centro no usa y sin multiplicar la operación?

## Drivers de decisión

Atributos de calidad (ISO/IEC 25010), en orden de prioridad:

1. **Seguridad** (confidencialidad y aislamiento; RNF-03, RNF-07). Un módulo inactivo no responde aunque la interfaz falle o alguien llame a la API directamente. El estado de un centro no es visible ni modificable desde otro. Superficie de ataque mínima ([SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)).
2. **Mantenibilidad** (modularidad, capacidad de ser probado). Una base de código, un esquema, sin migraciones por centro. Agregar un módulo no debe obligar a tocar a los demás. El equipo es de una persona.
3. **Eficiencia económica y operativa** (portabilidad). Una sola instancia que operar y respaldar. Costo directo adicional cero.
4. **Usabilidad** (RNF-01). El menú muestra solo lo activo y los errores se leen en español claro.
5. **Fiabilidad** (recuperabilidad). Desactivar es reversible y no destruye datos.
6. **Escalabilidad funcional.** Sumar centros y módulos sin rediseñar. Hoy se asumen tres centros; el diseño no fija un tope.
7. **Auditabilidad** (RF-04). Queda registrado quién activó o desactivó qué módulo, en qué centro y cuándo.

## Alternativas consideradas

1. **Opción A: banderas solo por despliegue.** Una variable de entorno con la lista de módulos activos; el mismo valor rige para todos los centros.
   - Pros: es lo más simple (una variable, sin tabla ni pantalla, horas de trabajo). No hay estado en base de datos que pueda quedar inconsistente. Apaga M1 de inmediato.
   - Contras: es todo o nada para la Regional, así que activar M1 para un centro lo muestra a los demás (carga cognitiva, RNF-01). Cada cambio exige reiniciar con acceso al servidor, y el superadmin regional no puede hacerlo solo desde la interfaz. No deja registro de quién cambió qué (RF-04). No permite activar M11 primero en el CCYT y después en otros centros.
2. **Opción B: una rama o una base de código por centro.**
   - Pros: máxima libertad de personalización por centro. El código de un centro no puede afectar al de otro en ejecución.
   - Contras: con una sola persona, mantener N bases de código es inviable. Cada corrección de seguridad (hay una [lista abierta de hallazgos](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md)) se porta y se prueba N veces. Las divergencias se acumulan hasta que fusionar deja de ser posible. Contradice «monolito modular primero» y fragmenta la evidencia de investigación (qué versión se evaluó).
3. **Opción C: instancias independientes por centro.** El mismo código, pero un despliegue y una base de datos por centro.
   - Pros: aislamiento físico máximo (base, colas y servidor propios). Un error de configuración afecta a un solo centro. Cada instancia puede elegir sus módulos con la opción A. Encaja con la residencia de datos por centro.
   - Contras: multiplica la operación por N (bases, Redis, respaldos, certificados, actualizaciones, migraciones). La IA Local necesita hardware propio por instancia (el mínimo orientativo es una máquina de 16 GB de RAM; ver ADR-0020), lo que sin presupuesto es inviable. No hay vista regional: el superadmin regional y cualquier reporte agregado tendrían que federar N bases. ADR-0003 ya descartó una base por centro (sus opciones B y C) por las mismas razones.
4. **Opción D (elegida): registro de módulos en dos niveles.** Disponibilidad por despliegue (variable de entorno) y activación por centro (tabla con RLS), con un guard en el servidor y el menú filtrado. Los módulos núcleo no se desactivan, las dependencias se validan y desactivar no borra datos.
   - Pros: una sola base de código, un despliegue y una base de datos (coherente con ADR-0003 y ADR-0016). Cada centro ve solo lo que usa. La activación es gradual y reversible, sin redespliegue ni acceso al servidor. La barrera real está en el servidor: el menú solo oculta. El estado de cada centro queda aislado por RLS y cada cambio queda auditado. Agregar un módulo es registrarlo y ponerle el guard, sin rellenar filas por centro. M1 deja de estar activo por defecto sin borrar código ([SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)).
   - Contras: es complejidad nueva y permanente (tabla, guard, caché, validación de dependencias, página de administración). Olvidar `@ModuleGate` en un endpoint deja accesible un módulo inactivo, y nada lo detecta salvo una prueba que lo exija. El guard solo cubre HTTP: los trabajos en segundo plano (relay del outbox, planificador de reuniones, informes) necesitan su propia comprobación. Cada módulo opcional duplica los casos de prueba (activo e inactivo) y exige una prueba de aislamiento entre centros. Un solo despliegue implica que todos los centros reciben la misma versión a la vez. El valor por defecto «activo» de un módulo nuevo lo enciende en los centros existentes sin que nadie lo decida.
5. **Opción E (descartada): dejar ADR-0018 como está.** Un centro, nueve módulos en el producto, M1 sin gobierno.
   - Pros: costo cero y sin complejidad nueva. La documentación anterior a este ADR ya describe el producto con nueve módulos.
   - Contras: no responde al alcance regional. M1 sigue cargado y expuesto ([SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)) y solo se apaga editando código. Todos los centros recibirían los mismos módulos. M3 no tiene lugar en el producto.

## Decisión

Adoptamos la **opción D**: un registro de módulos en dos niveles. La disponibilidad se fija por despliegue y la activación se guarda por centro en la base de datos, con RLS. Un guard en el servidor es la barrera real; el menú solo oculta.

**Por qué D.** En lo técnico, mantiene una sola base de código y de datos (ADR-0003, ADR-0016), pone la barrera en el servidor y aísla el estado de cada centro con el mismo mecanismo que ya aísla sus datos. Es reversible: desactivar no destruye nada. En lo económico, el costo marginal de un centro es una fila por módulo, sin hardware ni operación adicionales. La opción C multiplicaría el hardware de la IA, y la B multiplicaría el tiempo de mantenimiento de una sola persona. El costo de D es de implementación (migración, guard, caché, interfaz de administración y pruebas) y de complejidad permanente; este ADR no lo estima.

### Alcance del producto

- **Once módulos.** MVP: los nueve de la ponencia (M4, M9, M2, M10, M6, M7, M8, M5 y M11). Posteriores al MVP: M1 y M3.
- **Prioridad de construcción.** Primero los cimientos de seguridad y el registro de módulos, luego M11 IA Local.
- **Alcance regional.** Un solo despliegue multi-centro para la Regional Quindío. Cada centro ve solo sus datos (RLS, ADR-0003). El CCYT es el centro del piloto y del caso de estudio.
- **Roles de ámbito.** El superadmin (TI) es regional. Coordinación es por centro. No hay rol de «coordinación regional» en el MVP (pregunta abierta, más abajo).

### Registro de módulos

Claves en inglés (código) y nombres en español (interfaz).

| ID | Clave | Nombre en la interfaz | Tipo | En el MVP | Estado por defecto en un centro nuevo | Requiere |
|---|---|---|---|---|---|---|
| M4 | `administration` | Administración | núcleo | sí | siempre activo | n/a |
| M9 | `directory` | Fichas por jornada | núcleo | sí | siempre activo | `administration` |
| M2 | `notifications` | Notificaciones | núcleo | sí | siempre activo | `directory` |
| M10 | `emergency_contacts` | Contactos de emergencia | opcional | sí | activo | `directory` |
| M6 | `publications` | Noticias y campañas | opcional | sí | activo | `notifications`, `directory` |
| M7 | `surveys` | Encuestas | opcional | sí | activo | `notifications`, `directory` |
| M8 | `meetings` | Reuniones y agenda | opcional | sí | activo | `notifications`, `directory` |
| M5 | `reports` | Informes | opcional | sí | activo | `directory` |
| M11 | `local_ai` | IA Local | opcional | sí | activo solo si está disponible en el despliegue | `administration` |
| M1 | `snacks` | Servicio de alimentación (refrigerios) | opcional | no | **inactivo** | `notifications`, `directory` |
| M3 | `equipment` | Control de equipos portátiles (portería) | opcional | no | **inactivo y no disponible** hasta que exista | `directory` |

### Dos niveles

- **Despliegue.** La variable de entorno `MODULES_AVAILABLE` lista las claves disponibles, separadas por comas. Por defecto son todos los módulos implementados. Un módulo no disponible no se puede activar en ningún centro, y se comporta como inactivo en todos aunque tenga una fila `enabled = true` (consecuencia de la regla anterior). Los módulos núcleo siempre están disponibles.
- **Centro.** La tabla `center_modules` guarda el estado de cada módulo por centro. El estado efectivo es la fila de `center_modules` si existe; si no, el valor por defecto del registro. Así, agregar un módulo nuevo no exige rellenar filas.

### Reglas

1. Los módulos núcleo (M4, M9, M2) no se pueden desactivar. Los demás se activan o desactivan por centro.
2. No se puede **activar** un módulo si alguna de sus dependencias está inactiva, ni **desactivar** uno del que dependan otros módulos activos. Los mensajes salen en español y nombran el módulo que bloquea.
3. **Desactivar no borra datos.** Se conservan y reactivar los restaura. Mientras el módulo está inactivo:
   - sus endpoints responden `403` con el cuerpo `{ "statusCode": 403, "code": "MODULE_DISABLED", "module": "<clave>", "message": "El módulo «<nombre>» no está activo para tu centro." }`;
   - los endpoints públicos (por ejemplo, la confirmación de refrigerios) resuelven el centro desde el recurso y comprueban el módulo; si está inactivo responden `404`;
   - los planificadores (recordatorios de reuniones y similares) omiten los centros con el módulo inactivo;
   - los avisos ya encolados se entregan;
   - los informes omiten las secciones de los módulos inactivos.
4. Solo el **superadmin** activa o desactiva. Coordinación puede ver el estado de su centro.
5. Cada cambio se **audita** con las acciones `center_module.enabled` y `center_module.disabled`, con el centro, la clave y el usuario.
6. El estado se guarda en una caché en memoria por proceso, con TTL de 30 s, que se invalida al cambiar un módulo.
7. El rol `cafeteria` solo se asigna en centros con `snacks` activo, y `porteria` en centros con `snacks` o `equipment` activo (mejora opcional, no bloquea el MVP).

### Persistencia y API

```sql
create table center_modules (
  center_id   uuid        not null references centers(id),
  module_key  text        not null,
  enabled     boolean     not null,
  config      jsonb       not null default '{}',
  updated_by  uuid        references users(id),
  updated_at  timestamptz not null default now(),
  primary key (center_id, module_key)
);
```

- `center_modules` lleva **RLS con FORCE** por `center_id`, con el patrón `NULLIF(current_setting('app.centro_id', true), '')::uuid` de la migración 0006 en adelante. La migración se genera con Drizzle (ADR-0016) y el SQL de RLS va en una migración personalizada.
- `centers` gana `code text unique`, un código corto como «CCYT».
- El superadmin opera sobre un centro con `withTenant(centroObjetivo)`. **No se introduce suplantación de centro** (sin cabecera `X-Center-Id`): los endpoints de centros y módulos reciben el id del centro de forma explícita. Así el centro objetivo queda visible en la ruta y en la auditoría, y ningún otro endpoint puede operar sobre un centro ajeno por una cabecera.

| Endpoint | Quién | Resultado |
|---|---|---|
| `GET /api/me/modules` | Cualquier usuario autenticado | `{ centerId, modules: [{ id, key, name, core, enabled, available }] }` |
| `GET /api/centers/:id/modules` | Superadmin. Coordinación, solo su centro y en lectura | Estado de los módulos del centro |
| `PUT /api/centers/:id/modules/:key` con `{ enabled }` | Solo superadmin | Nuevo estado. Valida núcleo y dependencias, y audita |

El decorador `@ModuleGate('<clave>')` y el `ModuleEnabledGuard` se componen con los guards existentes (`JwtAuthGuard`, `RolesGuard`, `RequireTotpGuard`).

### Interfaz web

- `ModulesProvider` carga `/api/me/modules` al iniciar sesión. El menú y las rutas ocultan lo inactivo. Ante un `MODULE_DISABLED`, la aplicación vuelve a cargar el estado y muestra un aviso amable.
- Página **«Centros»** para el superadmin (RF-03 hoy no tiene interfaz): listar, crear y editar centros, y activar o desactivar módulos con una confirmación («los datos se conservan») y los mensajes de dependencias.

### Fuera de esta decisión

- El rol de coordinación regional y los reportes agregados entre centros.
- Los requisitos de M3 (dependen del diagnóstico de portería).
- La política de retención de datos de módulos inactivos.
- La edición de requisitos, casos de uso, historias de usuario y documentos de investigación: la hacen los paquetes de trabajo o el autor que corresponda.

## Consecuencias

### Positivas

- Una sola base de código, un despliegue y una base de datos sirven a varios centros. El costo operativo no crece con cada centro.
- Cada centro ve solo lo que usa, lo que reduce la carga cognitiva de usuarios con baja alfabetización digital (RNF-01).
- M1 deja de estar activo por defecto ([SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)) sin borrar trabajo probado, y volver a activarlo es un cambio de configuración.
- La activación es gradual: M11 puede encenderse primero en el CCYT (piloto) y después en otros centros, sin redespliegue.
- El mecanismo es reutilizable: un módulo nuevo se registra, se protege con el guard y se prueba.
- Los cambios de configuración quedan auditados (RF-04).
- RF-03 gana por fin una interfaz (página «Centros»).

### Negativas y trade-offs

- La complejidad nueva es permanente: tabla, guard, caché, validación de dependencias y página de administración. Para una sola persona es un costo de mantenimiento recurrente.
- El guard protege solo HTTP. El relay del outbox, el planificador de reuniones, los informes y los trabajos futuros necesitan su propia comprobación. Si se olvida, un módulo inactivo sigue actuando en segundo plano.
- Las pruebas crecen. Cada módulo opcional necesita casos activo e inactivo y una prueba de aislamiento entre dos centros. Hoy solo el directorio (M9) tiene una prueba de aislamiento entre dos centros por API (`directory.integration.spec.ts`); los demás módulos con datos por centro (M10, M2, M6, M7, M8 y M1) deben agregarla.
- Un solo despliegue implica la misma versión para todos los centros al mismo tiempo. No hay versión por centro.
- La caché de 30 s es por proceso: con más de un proceso de API, un cambio puede tardar hasta 30 s en verse en los otros. Con un solo proceso (ADR-0020) es inmediato.
- Un módulo nuevo con valor por defecto «activo» queda activo en los centros existentes que no tengan fila propia.
- Desactivar no es borrar. Los datos de un módulo inactivo siguen guardados, y la Ley 1581 pide finalidad y temporalidad. La política de retención sigue pendiente (R-02 del threat model).

### Riesgos

| Riesgo | Mitigación |
|---|---|
| Aislamiento incompleto al servir a varios centros reales. `users`, `centers` y `audit_log` no tienen RLS (hallazgo [SEG-15](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-15) de la auditoría de seguridad del 2026-10-30), y solo M9 prueba el aislamiento entre dos centros. | Cerrar [SEG-15](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-15) y completar las pruebas de aislamiento antes de cargar datos reales de un segundo centro. Es una condición de este ADR. |
| Activación errónea de un módulo, por el superadmin o por un valor por defecto. | Solo el superadmin cambia el estado, con confirmación en la interfaz y auditoría. `MODULES_AVAILABLE` limita lo disponible. M1 y M3 nacen inactivos. La migración que introduce un módulo sensible siembra filas explícitas para los centros existentes. |
| Endpoint o trabajo en segundo plano sin comprobación del módulo. | Regla de oro 6 de `AGENTS.md`. Prueba de arquitectura que falla si un controlador de módulo opcional no declara `@ModuleGate`. Pruebas de los planificadores. |
| Desvío de alcance: construir M1 o M3 antes de cerrar el MVP. | Orden de construcción fijado (cimientos, registro, M11, M5, después M1 y M3). Timeboxing y D4 de ADR-0013. |
| Pregunta del jurado o de quien lea el repositorio: ¿por qué hay once módulos si la ponencia muestra nueve? | Formulación sugerida en «Impacto en la investigación». El autor debe dejar la respuesta preparada en la guía del ponente (`docs/sennova/ponencia-v2/src/06-guia-estudio-ponente.md`), que este ADR no edita. |
| La validación del líder o del área no llega o es negativa. | Reversión: ADR-0019 pasa a «Rechazada» y ADR-0018 recupera su estado. El registro de módulos sigue sirviendo para mantener M1 apagado. |

### Deuda técnica asumida

- Caché por proceso sin invalidación distribuida. Basta con un proceso de API; con réplicas habrá que invalidar por Redis o bajar el TTL.
- Validación de dependencias sin caso real hoy: todas las dependencias del registro apuntan a módulos núcleo, que no se desactivan. Se implementa y se prueba con módulos de prueba, porque los módulos futuros pueden depender de uno opcional.
- La columna `config` (jsonb) queda reservada y sin consumidor en el MVP.
- Sin rol de coordinación regional ni reportes agregados entre centros.
- M1 conserva hallazgos de seguridad abiertos ([SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08)) que deben corregirse antes de activarlo en cualquier centro. Su código no evoluciona hasta después del MVP.
- M3 no tiene diagnóstico; sus requisitos (RF-49 a RF-57) están por confirmar en el ERS v0.3.

### Reemplazo parcial de ADR-0018

| Contenido de ADR-0018 | Tras este ADR |
|---|---|
| Nueve módulos, con la IA Local como módulo del piloto | Vigente como **MVP** y como alcance de la investigación. |
| M1 y M3 fuera del alcance del proyecto | **Reemplazado.** Vuelven al alcance del producto como módulos opcionales, inactivos por defecto. |
| Requisitos de M1 congelados en el ERS | **Reemplazado.** Pasan a ser requisitos de los módulos posteriores al MVP; lo actualiza el paquete que mantiene `docs/01-requisitos/`. |
| El software de M1 se conserva en el repositorio | Vigente. Ahora además se reutiliza como el módulo `snacks`. |
| La ponencia describe nueve módulos | Vigente. Es una decisión de presentación del autor y no se edita. |
| El semillero se llama E-QUID | Vigente. |
| Bloque de aprobación (firma del líder del semillero) | Sin cambios. ADR-0018 conserva su bloque de aprobación tal como está. |

### M1 y M3

- **M1 (`snacks`) reutiliza el código existente** (`apps/api/src/events`, `EventsPage`, `EventDetailPage`, `DeliveryPage`) con las correcciones de [SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08): la confirmación pública no debe pisar el estado `entregado`, `deliveries` debe ser único por participante, y el módulo deja de estar activo por defecto para entrar al registro como disponible pero inactivo. Sus requisitos, hoy congelados en el ERS (RF-12 a RF-21, RF-27 y RF-40, con los CU-10 a CU-17, CU-22 y CU-34 y las HU-10 a HU-19, HU-25 y HU-37), vuelven a ser requisitos de un módulo posterior al MVP.
- **M3 (`equipment`) es desarrollo nuevo y sus requisitos (RF-49 a RF-57) están por confirmar en el ERS v0.3.** Falta el diagnóstico de portería: qué se registra, quién lo opera, con qué dispositivos y con qué conectividad. La SPEC v0.2 lo describía como registro de ingreso y salida en modo kiosco, con visitantes y reportes, rol Vigilante/Portería con TOTP obligatorio y PWA offline-first (ADR-0008 D4 ya previó el modo kiosco). Mientras no exista, su clave figura en el registro como inactivo y no disponible.

### Impacto en la investigación

- **El caso de estudio y el piloto no cambian.** Siguen siendo el CCYT, con 1–2 fichas y la información representativa que entregue el área. El producto sirve a la Regional, pero la investigación no evalúa a los demás centros.
- **Validez externa.** Los resultados del piloto describen al CCYT. No se extrapolan a otros centros sin evidencia propia.
- **M1 y M3 quedan fuera de la evaluación.** No se miden indicadores de ellos.
- **La ponencia sigue mostrando nueve módulos**, que son los que el piloto evalúa. Condición: ningún documento debe afirmar que el producto tiene solo nueve módulos. Formulación sugerida: «El piloto y la evaluación cubren nueve módulos; el producto incluye además dos módulos opcionales, fuera del alcance de la evaluación».
- **Documentos del autor que deben decir lo mismo** (este ADR no los edita): `docs/sennova/01-protocolo-investigacion.md`, `docs/sennova/02-ficha-registro-proyecto.md`, el `.docx` del proyecto, el póster y la ponencia. Puntos por alinear: alcance regional del producto frente a caso de estudio en el CCYT, y once módulos en el producto frente a nueve en el MVP y la evaluación. Actualización 2026-10-30: el protocolo y la ficha ya llevan una nota de alcance que remite a este ADR, sin cambios en objetivos, preguntas ni diseño metodológico; el `.docx`, el póster y la ponencia siguen pendientes.

### Preguntas abiertas

1. **Rol de «coordinación regional».** Hoy el superadmin (TI) es regional y Coordinación es por centro, así que nadie de Bienestar ve indicadores de toda la Regional. Si se necesita, hay que definir el rol, políticas RLS de lectura agregada y su auditoría. Queda fuera del MVP. Decide el autor con el área y la Regional.
2. **Reportes agregados entre centros.** Mismo bloque que la pregunta 1. Deberían ser agregados sin datos personales y con un mínimo de respuestas por grupo.
3. **`/api/me/modules` para un usuario sin centro.** El superadmin regional no pertenece a un centro. Propuesta a confirmar al implementar: `centerId: null` y `enabled` igual a `available`, con el estado por centro en la página «Centros».
4. **Lista de centros y coordinadores.** Hay que confirmar con la Regional cuáles son los tres centros, su `code` y quién coordina cada uno.
5. **Retención de datos de módulos inactivos** (R-02 del threat model).
6. **Validación.** Líder del Semillero E-QUID y área de Bienestar al Aprendiz.

## Trazabilidad

| Elemento | Relación con esta decisión |
|---|---|
| RF-03 / CU-03 Administrar centros | Se extiende: el superadmin también gestiona los módulos de cada centro. Gana la página «Centros». |
| RF-04 / CU-04 Consultar auditoría | Los cambios de módulos generan registros auditables. |
| RF-02 / CU-02 Gestionar usuarios y roles | Regla opcional: `cafeteria` y `porteria` según los módulos activos del centro. |
| RNF-01 Usabilidad | El menú y las rutas ocultan lo inactivo. |
| RNF-03 Ley 1581 | Los datos de un módulo inactivo se conservan; la retención sigue pendiente. |
| RNF-07 Aislamiento multi-tenant | `center_modules` con RLS FORCE y prueba de aislamiento obligatoria por módulo. |
| RF-43 a RF-46 (M11) | M11 se activa por defecto solo si el despliegue lo tiene disponible. |
| M1: RF-12 a RF-21, RF-27, RF-40; CU-10 a CU-17, CU-22, CU-34; HU-10 a HU-19, HU-25, HU-37 | Dejan de estar «congelados». |
| M3 | RF-49 a RF-57, CU-46 a CU-53 y HU-49 a HU-57 (ERS v0.3), todos por confirmar con el diagnóstico de portería. |

Los requisitos nuevos que nacen de esta decisión (gestión de módulos por centro, página «Centros», estado de módulos para el usuario) los registra en el ERS el paquete que mantiene `docs/01-requisitos/`. Este ADR no les asigna identificador.

## Cumplimiento / verificación

**Pruebas** (condición para dar por implementada la decisión):

1. **Por cada módulo opcional** (M10, M6, M7, M8, M5, M11 y M1): con el módulo inactivo, todos sus endpoints responden `403` con el cuerpo `MODULE_DISABLED` (los públicos, `404`); con el módulo activo funcionan.
2. **Aislamiento entre al menos dos centros en cada módulo con datos por centro**: el centro B no ve ni modifica datos del A, y desactivar un módulo en A no afecta a B. Línea base verificada el 2026-10-30: solo M9 la tiene.
3. **Registro**: el núcleo no se puede desactivar. Las dependencias se validan (con módulos de prueba). Sin fila, el estado es el valor por defecto. `MODULES_AVAILABLE` impide activar un módulo no disponible. Solo el superadmin cambia el estado (coordinación recibe `403` en el `PUT` y solo lee su centro). `center_modules` bajo RLS: sin contexto de centro no se lee ni se escribe nada.
4. **Auditoría**: cada cambio produce un registro `center_module.enabled` o `center_module.disabled` con centro, clave y usuario.
5. **Caché**: el cambio se ve de inmediato en el mismo proceso y, como máximo, a los 30 s.
6. **Segundo plano**: un recordatorio vencido de una reunión de un centro con `meetings` inactivo no se encola. Al reactivar, se encola una sola vez. Los avisos ya encolados se entregan. El informe omite las secciones de módulos inactivos.
7. **Web**: el menú y las rutas ocultan lo inactivo. Ante `MODULE_DISABLED` se recarga el estado y se muestra el aviso. La página «Centros» pide confirmación y muestra los mensajes de dependencias.
8. **Prueba de arquitectura**: ningún controlador de un módulo opcional queda sin `@ModuleGate`. Falla la integración continua si falta.

**Métricas y umbrales:**

- 100 % de los módulos opcionales con prueba de `MODULE_DISABLED` y de aislamiento entre dos centros antes de activarlos en un segundo centro con datos reales.
- Cero endpoints de módulos opcionales sin guard.
- Un cambio de estado se refleja en 30 s o menos.

**Revisiones:**

- La regla de oro 6 de `AGENTS.md` se revisa en cada solicitud de integración.
- Se revisa este ADR cuando: el líder del semillero y el área validen o rechacen; se defina el rol de coordinación regional; se agregue el primer módulo posterior a M11; o la API corra en más de un proceso.

**Código y solicitudes de integración:** pendientes. El trabajo vive en la rama `feat/mvp-regional-foundations` y todavía no tiene commits. Se enlazarán aquí al cerrar el paquete.

## Aprobación

| Rol | Nombre | Estado | Fecha |
|---|---|---|---|
| Semillerista / autor | Nelson Fabián Gallego Sánchez | Decisión tomada | 2026-10-30 |
| Líder del Semillero de investigación E-QUID | — | Pendiente de validar | — |
| Coordinación del área de Bienestar al Aprendiz | — | Pendiente de validar | — |

## Enlaces

- [ADR-0003](./ADR-0003-postgresql-rls-multi-tenant.md), [ADR-0013](./ADR-0013-alcance-piloto-orden-construccion.md), [ADR-0016](./ADR-0016-orm-drizzle-migraciones-sql.md), [ADR-0018](./ADR-0018-alcance-cierre-modulos-y-conservacion-codigo.md), [ADR-0020](./ADR-0020-topologia-de-despliegue-de-referencia.md)
- `SPEC.md` v0.4 §2 (módulos), §3 (actores), §4 (arquitectura) y §9 (riesgos)
- `docs/01-requisitos/01-ers-borrador-v0.1.md` (RF-03, RF-04, RNF-01, RNF-03, RNF-07) y `docs/01-requisitos/02-casos-de-uso.md` (CU-03, CU-04)
- `docs/02-arquitectura/03-threat-model.md` (R-02)
- [Hallazgos de la auditoría previa a la entrega del 2026-10-30](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md) (seguridad y corrección; commit auditado `875dbd2`): [SEG-08](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-08), [SEG-15](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#seg-15) y [L10](../04-construccion/02-hallazgos-auditoria-pre-entrega-2026-10-30.md#l10). Este ADR resume lo que usa de ella.
