# Política de datos de la IA Local (M11)

**Estado:** política técnica v1.0, pendiente de revisión jurídica (cola E8).
**Aplica a:** base documental, consultas y clasificación de M11.

## 1. Principios

1. **Datos del centro, no de la nube.** La extracción, los embeddings, la recuperación y la
   generación ocurren en la infraestructura del área. La configuración por defecto de Ollama es
   `127.0.0.1:11435` y el sidecar no llama a servicios externos.
2. **Minimización.** Se indexan manuales y normativa, no expedientes, listados de aprendices,
   bases de contactos ni correos.
3. **Revisión humana.** Toda respuesta es un borrador: una persona la revisa y decide antes de
   usarla. La interfaz lo declara de forma visible.
4. **Trazabilidad.** Cada consulta registra en `audit_log` si encontró respuesta, cuántos
   fragmentos usó y qué documentos citó; no guarda el texto de la pregunta ni la respuesta.
5. **Separación por centro.** Documentos y fragmentos tienen RLS por `center_id`; un centro no
   puede listar, consultar ni borrar la base de otro.

## 2. Controles implementados

- Rechazo de correos, teléfonos y números de documento evidentes al indexar.
- Extracción de TXT, Markdown, HTML, PDF y DOCX; los PDF escaneados sin texto se rechazan.
- Versión y `updated_at` explícitos por documento; el borrado elimina documento y fragmentos.
- Auditoría de indexación, borrado, consulta y clasificación.
- Mensaje de clasificación no se persiste: solo tema, tono y validez.
- `test_local_only.py` verifica que el host de Ollama por defecto sea loopback.

## 3. Límites y decisiones pendientes

- El detector actual es **léxico**: no reconoce nombres propios ni datos personales implícitos.
  No se debe indexar texto narrativo con personas identificables sin anonimizarlo.
- Falta la prueba de red aislada en el servidor del área (cola E9).
- Falta definir retención, borrado por solicitud del titular y responsable del índice (E8).
- Los documentos regionales compartidos no están habilitados en este corte.
- La revisión jurídica debe aprobar esta política antes de usar datos reales de aprendices o
  menores.
