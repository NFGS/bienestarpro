# Ambiente de pruebas aislado

Este entorno sirve para pruebas funcionales, E2E, validación de UX y simulación de escenarios
con datos sintéticos. **No es producción** y no debe publicarse en Internet.

## Diferencias deliberadas con producción

| Aspecto | Producción | Pruebas |
|---|---|---|
| Orquestación | Docker Compose + Caddy + TLS | Servicios locales sin TLS |
| PostgreSQL | No expuesto | `127.0.0.1:55444` |
| Redis | No expuesto | `127.0.0.1:56444`, sin persistencia |
| Correo | SMTP institucional | MailHog en `http://127.0.0.1:58035` |
| Push | VAPID reales del despliegue | VAPID efímeras, rotadas al desplegar |
| Datos | Reales minimizados | 100% sintéticos y desechables |
| OpenAPI | Apagado por defecto | Habilitado en `/api/docs` (Swagger UI) |
| API/Web | Caddy, mismo origen | Vite + API en puertos separados |

## Ciclo de vida

```bash
# Levantar infraestructura, migrar, aprovisionar rol y sembrar demo
bash infra/scripts/test-env.sh up

# Terminal 1: API
bash infra/scripts/test-env.sh api

# Terminal 2: Web
bash infra/scripts/test-env.sh web

# Comprobar readiness, OpenAPI y login demo
bash infra/scripts/test-env.sh smoke

# Estado / tablas
bash infra/scripts/test-env.sh status

# Apagar sin borrar datos
bash infra/scripts/test-env.sh down

# Borrar volúmenes y recrear desde cero
bash infra/scripts/test-env.sh reset
```

- Web: `http://127.0.0.1:5173`
- API: `http://127.0.0.1:3001/api`
- Swagger UI: `http://127.0.0.1:3001/api/docs`
- MailHog: `http://127.0.0.1:58035`
- Demo: `coordinacion.demo@bienestarpro.local` / `DemoPrueba2026*`

`infra/.env.test` se genera automáticamente, está ignorado por git y contiene secretos efímeros.
No reutilizar esas claves fuera de este entorno.

## Menores de edad en el piloto

La simulación debe usar **datos ficticios** y probar:

1. Consentimiento de representante legal antes de encuestas identificadas.
2. Exclusión de menores de comunicaciones masivas sin consentimiento.
3. Minimización de datos y retención limitada.
4. Borrado por titular y trazabilidad de la solicitud.
5. Respuestas anónimas con umbral mínimo de agregación.

No cargar datos reales de menores en este ambiente. Las pruebas con menores reales requieren
autorización institucional, consentimiento informado y revisión jurídica.

## Rotación de VAPID

Las claves generadas aquí son solo para probar push. Antes del despliegue:

1. Generar un par nuevo en el servidor.
2. Reemplazar `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`.
3. Invalidar suscripciones viejas o pedir re-suscripción.
4. Verificar que la clave privada nunca llegue al repositorio ni al frontend.


## Prueba omitida por diseño

`apps/api/src/local-ai/local-ai.real-rag.integration.spec.ts` se omite cuando no se ejecuta con
`AI_REAL=1`. Es una prueba de humo real que requiere el sidecar Python y Ollama con el modelo
cargado; no es un fallo ni una brecha de cobertura unitaria. El E2E full-stack usa un sidecar
determinista para M11 y sí se ejecuta siempre.
