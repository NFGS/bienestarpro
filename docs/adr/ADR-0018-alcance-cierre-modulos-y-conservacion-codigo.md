# ADR-0018: Alcance del proyecto — retiro documental de los módulos de servicio de alimentación y control de equipos

- **Estado:** Reemplazada parcialmente por ADR-0019 (2026-10-30)
- **Fecha:** 2026-10-27
- **Decisores:** Nelson Fabián Gallego Sánchez (semillerista, autor del proyecto) · coordinación del área de Bienestar al Aprendiz (reunión de 2026-10-27) · líder del Semillero E-QUID
- **Ámbito:** Alcance documental del proyecto (qué módulos se documentan y se presentan). **No** elimina el software ya construido: el del módulo de servicio de alimentación se conserva intacto, en espera de decisión posterior (ver Opciones y Consecuencias).
- **Relacionados:** [ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md) (alcance regional y módulos activables; reemplaza parcialmente a este ADR) · [ADR-0013](./ADR-0013-alcance-piloto-orden-construccion.md) (alcance del piloto y orden de construcción) · [ADR-0002](./ADR-0002-stack-nestjs-sidecar-python.md) (stack del core) · `docs/sennova/ponencia-v2/src/05-alcance-documental-v2.md` · `SPEC.md` v0.3 · `docs/01-requisitos/01-ers-borrador-v0.1.md` v0.2

## Contexto y problema

El proyecto del Semillero de investigación E-QUID nació para resolver una problemática interna del Centro de Comercio y Turismo del SENA, en Armenia: el área de Bienestar al Aprendiz administra beneficios y servicios para una población numerosa de aprendices con un equipo reducido de funcionarios que cumple múltiples funciones simultáneas.

En la reunión con el área (2026-10-27) se ajustó el alcance del proyecto. Tres hechos determinaron el ajuste:

1. **El área mantiene** la gestión del servicio de alimentación y del control de equipos: no formaba parte del problema a resolver. El proyecto se enfoca en **centralizar la información y la comunicación** del área, no en automatizar procesos operativos que el área mantiene por sus propias vías.
2. **La plataforma sigue en desarrollo y el piloto no ha comenzado.** El piloto previsto (1–2 fichas) está en la fase siguiente, y la evaluación pre/post de indicadores aún no tiene línea base capturada con el área.
3. **El semillero se llama E-QUID.** El nombre «Semillero de investigación SENNOVA» que aparecía en la documentación anterior correspondía al sistema de I+D+i del SENA, no al semillero del proyecto.

Al mismo tiempo, **la aplicación de IA Local entra en el alcance**: es un módulo nuevo (consulta de la normativa y los manuales del área con citas, y clasificación de mensajes por tema y tono) que se ejecuta en la infraestructura del área.

Esto obliga a decidir qué ocurre con el **software ya construido** de los dos módulos que salen del alcance: el de servicio de alimentación (`apps/api/src/events`, con sus pantallas `EventsPage`, `EventDetailPage` y `DeliveryPage`) y el de control de equipos (kiosco de portería, `M3`, diagnosticado y nunca construido).

Restricciones consideradas:

- El repositorio es público y su contenido es la evidencia técnica del proyecto: eliminar código ya probado y documentado reduce la trazabilidad de lo construido y el valor formativo del semillero.
- El código de los módulos retirados es **independiente** del resto: no está acoplado a los módulos vigentes, de modo que retirarlo no obliga a tocar nada más.
- La descripción del proyecto (ponencia, póster, ERS, protocolo) debe ser **fiel al alcance acordado**; el repositorio, en cambio, refleja la historia de construcción.

## Alternativas consideradas

1. **Opción A (elegida):** retirar los módulos del **alcance del proyecto** (documentación: ponencia, póster, ERS, casos de uso e historias; y requisitos) y **conservar el software en el repositorio**, claramente marcado como fuera de alcance.
   - Pros: la descripción del proyecto es veraz y coherente con lo acordado; se conserva el valor formativo y la evidencia de lo construido; retirar el código es una decisión reversible y aislado; no hay riesgo de romper los módulos vigentes.
   - Contras: el repositorio contiene software que no corresponde al alcance, lo que puede confundir a quien lo revise; el cliente podría interpretar que la funcionalidad sigue disponible.
2. **Opción B:** retirar también el software de los módulos del alcance (eliminar `events`, las pantallas de entrega y sus pruebas, y las migraciones asociadas).
   - Pros: el repositorio refleja exactamente el alcance; no hay ambigüedad.
   - Contras: se destruye trabajo probado y documentado sin necesidad técnica; obliga a revisar las 21 migraciones y las suites de prueba; es una operación destructiva y difícil de revertir; reduce la evidencia de construcción del semillero ante el jurado.
3. **Opción C:** mantener los módulos dentro del alcance y volver a la descripción original (refrigerios y control de equipos incluidos).
   - Pros: no requiere ningún cambio documental.
   - Contras: contradice lo acordado con el área y lo que el proyecto realmente va a validar; obligaría a explicar en la sustentación un alcance que el área no pidió; retrasando el piloto.

## Decisión

Aplicamos la **opción A**: el servicio de alimentación y el control de equipos **dejan de formar parte del alcance del proyecto** en la documentación (ERS, casos de uso, historias de usuario, matriz de trazabilidad, `SPEC.md`, protocolo, ficha de registro, póster, proyecto `.docx` y ponencia) y su **software se conserva en el repositorio**, identificado como fuera de alcance.

El alcance vigente queda en **nueve módulos** (ocho de gestión más la aplicación de IA Local) y la aplicación de IA Local se incorpora como módulo del piloto.

Los requisitos de los módulos retirados **no se borran**: quedan en secciones de congelados en el ERS, los casos de uso y las historias de usuario, con su identificador original y el motivo, para conservar la trazabilidad y el histórico.

## Consecuencias

- **Positivas:** la documentación del proyecto describe exactamente lo que se va a construir y validar; la presentación, el póster y el `.docx` del proyecto son coherentes entre sí y con el código vigente; se conserva el valor formativo del semillero (nueve módulos construidos y verificados, con sus suites de prueba); la decisión es reversible (retirar el software más adelante es un cambio acotado, con su propio ADR).
- **Negativas:** el repositorio contiene software fuera del alcance; hay que marcarlo para que no se confunda con lo que se entrega (se añade una nota en el `README.md` y en el ADR-0013).
- **Riesgos:** que el cliente o el jurado lean el repositorio y presupongan que la funcionalidad de servicio de alimentación y de control de equipos está dentro del producto. Se mitiga con la nota explícita en el `README.md` y con la presentación, que describe el alcance vigente.
- **Impacto en la investigación:** el alcance de la muestra y del piloto no cambia: 1–2 fichas del Centro de Comercio y Turismo, con la información representativa entregada por el área.

## Tarea posterior (no cubierto por este ADR)

Si en el futuro se decide retirar también el software de los módulos fuera de alcance, debe hacerse en un ADR aparte, con su propio plan de migración de base de datos y su propia verificación de pruebas.

## Aprobación

| Rol | Nombre | Aprobación | Fecha |
|---|---|---|---|
| Semillerista / autor | Nelson Fabián Gallego Sánchez | Aprobada | 2026-10-27 |
| Coordinación del área de Bienestar al Aprendiz (Centro de Comercio y Turismo) | — | Participó en la reunión de alcance (2026-10-27) | 2026-10-27 |
| Líder del Semillero de investigación E-QUID | — | **Pendiente de firma** en la presentación del encuentro | — |

La firma del líder del semillero queda registrada en la presentación del encuentro. Para dejar constancia
en la documentación, una vez firmada se ejecuta:

```bash
python3 docs/adr/firmar_adr_0018.py --nombre "Nombre completo" --fecha AAAA-MM-DD
```

El script cambia el estado de este ADR a «Aceptada y firmada», rellena la fila anterior, actualiza la fila
y la bitácora del índice `docs/adr/README.md` y comprueba que no quede ninguna referencia a la firma
pendiente. No firma en nombre de nadie: exige el nombre explícito de quien firma.

## Nota posterior (2026-10-30)

[ADR-0019](./ADR-0019-alcance-regional-y-modulos-activables.md) reemplaza parcialmente este ADR. Las menciones de arriba a «nueve módulos» corresponden hoy al **MVP**; el producto tiene **once** módulos. El servicio de alimentación (M1) y el control de equipos (M3) vuelven al producto como módulos opcionales posteriores al MVP, inactivos por defecto en cada centro, y siguen fuera de la evaluación de la investigación. Siguen vigentes: la IA Local pertenece al MVP, el semillero se llama E-QUID, el software de M1 se conserva y el bloque de aprobación. Actualización 2026-11-02: la ponencia v4 muestra once módulos; el piloto y la evaluación siguen cubriendo nueve. La tabla «Reemplazo parcial de ADR-0018» de ADR-0019 detalla qué se reemplaza.
