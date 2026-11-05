import { Injectable } from '@nestjs/common';

interface Sample {
  count: number;
  durationMs: number;
}

/**
 * Métricas mínimas para Prometheus, sin dependencias externas. El endpoint se protege con
 * `METRICS_TOKEN`; si no está definido no se publica en producción.
 */
@Injectable()
export class MetricsService {
  private readonly requests = new Map<string, Sample>();
  private startedAt = Date.now();

  record(method: string, route: string, status: number, durationMs: number): void {
    const key = `${method}|${route}|${status}`;
    const current = this.requests.get(key) ?? { count: 0, durationMs: 0 };
    this.requests.set(key, {
      count: current.count + 1,
      durationMs: current.durationMs + Math.max(0, durationMs),
    });
  }

  render(): string {
    const lines = [
      '# HELP bienestarpro_http_requests_total Total de peticiones HTTP.',
      '# TYPE bienestarpro_http_requests_total counter',
    ];
    for (const [key, sample] of this.requests) {
      const [method, route, status] = key.split('|');
      lines.push(
        `bienestarpro_http_requests_total{method="${method}",route="${route}",status="${status}"} ${sample.count}`,
      );
    }
    lines.push(
      '# HELP bienestarpro_http_request_duration_ms_sum Duración acumulada por ruta.',
      '# TYPE bienestarpro_http_request_duration_ms_sum counter',
    );
    for (const [key, sample] of this.requests) {
      const [method, route, status] = key.split('|');
      lines.push(
        `bienestarpro_http_request_duration_ms_sum{method="${method}",route="${route}",status="${status}"} ${sample.durationMs}`,
      );
    }
    lines.push(
      '# HELP bienestarpro_process_uptime_seconds Segundos desde el arranque.',
      '# TYPE bienestarpro_process_uptime_seconds gauge',
      `bienestarpro_process_uptime_seconds ${Math.floor((Date.now() - this.startedAt) / 1000)}`,
    );
    return `${lines.join('\n')}\n`;
  }

  reset(): void {
    this.requests.clear();
    this.startedAt = Date.now();
  }
}
