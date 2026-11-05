# Observabilidad

La API expone métricas Prometheus en:

```text
GET /api/health/metrics
Authorization: Bearer $METRICS_TOKEN
```

En producción, si `METRICS_TOKEN` no está definido, el endpoint responde 404.

## Series

- `bienestarpro_http_requests_total{method,route,status}`
- `bienestarpro_http_request_duration_ms_sum{method,route,status}`
- `bienestarpro_process_uptime_seconds`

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
