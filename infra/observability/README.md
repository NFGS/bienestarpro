# Observabilidad

La API expone métricas Prometheus en:

```text
GET /api/health/metrics
Authorization: Bearer $METRICS_TOKEN
```

En producción, si `METRICS_TOKEN` no está definido, el endpoint responde 404. En desarrollo se
permite sin token.

## Series

- `bienestarpro_http_requests_total{method,route,status}`
- `bienestarpro_http_request_duration_ms_sum{method,route,status}`
- `bienestarpro_process_uptime_seconds`

## Stack local

Con la API de pruebas escuchando en `127.0.0.1:3001`:

```bash
docker compose -f infra/observability/docker-compose.yml up -d
```

- Prometheus: `http://127.0.0.1:59090`
- Alertmanager: `http://127.0.0.1:59093`
- Grafana: `http://127.0.0.1:59030` (`admin` / `admin`)
- Datasource Prometheus ya provisionado.

En producción, `prometheus.yml` debe apuntar a `api:3001`, montar el token y configurar el
receptor real en `alertmanager.yml`.

## Consultas útiles

```promql
# peticiones por estado
sum by (status) (rate(bienestarpro_http_requests_total[5m]))

# latencia media
sum(rate(bienestarpro_http_request_duration_ms_sum[5m]))
/
sum(rate(bienestarpro_http_requests_total[5m]))
```

Las reglas de `alerts.yml` cubren 5xx, latencia media y ausencia de tráfico. Para alertas de
disponibilidad externa se debe consultar también `/api/health/ready` desde el monitor.


## Overlay de producción

```bash
METRICS_TOKEN_FILE=/ruta/segura/metrics_token \
GRAFANA_ADMIN_PASSWORD='...' \
docker compose -p bienestarpro \
  -f infra/docker-compose.prod.yml \
  -f infra/docker-compose.observability.yml up -d
```

El archivo `metrics_token` debe contener el mismo valor de `METRICS_TOKEN` configurado en la API.
El overlay usa `prometheus.prod.yml`, que apunta a `api:3001` dentro de la red de Compose.
