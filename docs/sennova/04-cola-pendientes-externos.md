# Cola de pendientes externos — BienestarPro (2026-11-02)

Esta cola contiene lo que **no se cierra con código** y que no bloquea la demo técnica. El software
M5/M11 ya está implementado y verificado; cada fila tiene un responsable y una evidencia esperada.

| # | Pendiente | Responsable | Depende de | Evidencia que lo cierra | Estado |
|---|---|---|---|---|---|
| E1 | Discovery con el área (9 sesiones, AS-IS y acta) | Autor + Bienestar | Agenda del área | Fichas `docs/00-discovery/12-*`, AS-IS y acta firmada | En cola |
| E2 | Línea base de indicadores (semana típica y pico) | Autor + Bienestar | E1 | `05-baseline-metricas.md` diligenciado | En cola |
| E3 | Validación de requisitos con el área | Autor + Bienestar | E1/E2 | Matriz RF↔CU↔HU sin «por confirmar» | En cola |
| E4 | Evaluación SUS y pre/post del piloto | Autor + aprendices | Piloto y E2 | Informe de resultados y consentimientos | En cola |
| E5 | Aval del semillero, grupo, línea y tutor | Líder SENNOVA | Reunión | Acta de aval | En cola |
| E6 | Licencia y titularidad (ADR-0010) | UPI/SAPI + SENA | Concepto jurídico | Licencia aprobada y registrada | En cola |
| E7 | Registro DNDA del software | Autor + SENA | E6 | Radicado DNDA | En cola |
| E8 | Revisión jurídica Ley 1581 (menores, retención, transferencia) | Jurídica | Política de tratamiento | Concepto y política publicada | En cola |
| E9 | Prueba de red aislada del despliegue (M11) | Autor/DevOps | Servidor del área | Consulta respondida con salida a Internet bloqueada | En cola técnica |
| E10 | Envío programado de informes M5 | Autor | Servidor y correo | Implementado con `ReportsScheduler` y el hub; validar en despliegue | ✔ técnico |
| E11 | Detector avanzado de datos personales (nombres, contexto) | Autor | Política E8 | Detector léxico de correos/teléfonos/documentos implementado; NER pendiente | ◐ técnico |
| E13 | Aprobar retención de visitantes (180 días) y borrado por titular | Jurídica | E8 | Política `06-politica-retencion-visitantes.md` aprobada | En cola |
| E14 | Regenerar ponencia/póster con 11 módulos y cifras ERS | Autor/Diseño | Revisión editorial | PPTX/PDF con 11 módulos y verificación de cifras | ✔ técnico (2026-11-02) |
| E12 | WhatsApp/push operativos | Autor + Meta/VAPID | Trámites | Push técnico con VAPID y E2E local; WhatsApp y claves de despliegue pendientes | ◐ técnico |

## Regla

Ningún pendiente de esta cola se declara «hecho» sin su evidencia. Los pendientes técnicos E9–E11
no impiden la demo con datos sintéticos, pero sí deben cerrarse antes de operar con datos reales.
