import 'reflect-metadata';

// La web real envía esta cabecera; SameOriginGuard la exige en ingreso (ADR-0021).
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin' } as const;
import { Controller, Get, Logger, ValidationPipe } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import IORedis from 'ioredis';
import type { Logger as PinoLogger } from 'pino';
import { randomInt } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import {
  DEFAULT_BODY_LIMIT_BYTES,
  DEFAULT_RATE_LIMIT_MAX,
  DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
} from '../config/http-config';
import type { RateLimitSettings, TrustProxySetting } from '../config/http-config';
import { HealthModule } from '../health/health.module';
import { createRootLogger } from '../logging/logger';
import { PinoNestLogger } from '../logging/nest-logger';
import { configureHttp, createFastifyAdapter } from './bootstrap';

const LOGIN_PAYLOAD = {
  identifier: 'nadie.existe@bienestarpro.local',
  password: 'ClaveIncorrecta1*',
};

/**
 * IP distinta en cada llamada (rango de pruebas de red 198.18.0.0/15, fuera de 10.0.0.0/8).
 * El tercer octeto es aleatorio por corrida: las claves de Redis duran 60 s y no deben chocar
 * con las de una corrida anterior.
 */
const RUN_OCTET = randomInt(0, 256);
let ipCounter = 0;
function freshIp(): string {
  ipCounter += 1;
  return `198.18.${RUN_OCTET}.${ipCounter}`;
}

function randomPrivateIp(): string {
  return `10.${randomInt(0, 256)}.${randomInt(0, 256)}.${randomInt(1, 255)}`;
}

interface TestAppOptions {
  module?: 'app' | 'health';
  rateLimit?: Partial<RateLimitSettings>;
  trustProxy?: TrustProxySetting;
  bodyLimit?: number;
  hsts?: boolean;
  cors?: boolean;
  logger?: PinoLogger;
  extraControllers?: (new () => unknown)[];
}

async function createTestApp(options: TestAppOptions = {}): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [options.module === 'health' ? HealthModule : AppModule],
    controllers: options.extraControllers ?? [],
  }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(
      {
        trustProxy: options.trustProxy ?? false,
        bodyLimit: options.bodyLimit ?? DEFAULT_BODY_LIMIT_BYTES,
      },
      options.logger,
    ),
  );
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  if (options.cors) {
    app.enableCors({ origin: ['http://localhost:5173'] });
  }
  await configureHttp(app, {
    hsts: options.hsts ?? false,
    rateLimit: {
      enabled: true,
      max: 5,
      windowSeconds: DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
      loginMax: 3,
      publicMax: 4,
      ...options.rateLimit,
    },
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

async function hit(
  app: NestFastifyApplication,
  ip: string,
  request: { method?: 'GET' | 'POST'; url: string; payload?: object; headers?: Record<string, string> } = {
    url: '/api/health',
  },
) {
  return app.inject({
    method: request.method ?? 'GET',
    url: request.url,
    payload: request.payload,
    headers: request.headers,
    remoteAddress: ip,
  });
}

describe('Límites de uso por IP (SEG-10) con almacén en memoria', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp({ cors: true });
  });

  afterAll(async () => {
    await app.close();
  });

  it('el entorno de pruebas deja el limitador apagado para el resto de las suites', () => {
    expect(process.env.RATE_LIMIT_ENABLED).toBe('false');
  });

  it('limita el resto de la API y responde 429 en español con Retry-After', async () => {
    const ip = freshIp();
    for (let i = 1; i <= 5; i++) {
      const ok = await hit(app, ip);
      expect(ok.statusCode).toBe(200);
      expect(ok.headers['x-ratelimit-limit']).toBe('5');
      expect(ok.headers['x-ratelimit-remaining']).toBe(String(5 - i));
    }
    const limited = await hit(app, ip);
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(DEFAULT_RATE_LIMIT_WINDOW_SECONDS);
    const body = limited.json();
    expect(body).toMatchObject({ statusCode: 429, error: 'Too Many Requests', code: 'rate_limited' });
    expect(body.message).toMatch(/^Hiciste demasiadas solicitudes desde esta conexión\. Espera \d+ (segundos?|minutos?) e inténtalo de nuevo\.$/);
  });

  it('POST /api/auth/login tiene su propio límite (3 en la prueba) y no consume el general', async () => {
    const ip = freshIp();
    for (let i = 0; i < 3; i++) {
      const res = await hit(app, ip, { method: 'POST', url: '/api/auth/login', headers: SAME_ORIGIN, payload: LOGIN_PAYLOAD });
      expect(res.statusCode).toBe(401);
    }
    const limited = await hit(app, ip, { method: 'POST', url: '/api/auth/login', headers: SAME_ORIGIN, payload: LOGIN_PAYLOAD });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.json().message).toMatch(/^Hiciste demasiados intentos de ingreso desde esta conexión\./);

    // El resto de la API sigue disponible para esa IP.
    const health = await hit(app, ip);
    expect(health.statusCode).toBe(200);
    expect(health.headers['x-ratelimit-remaining']).toBe('4');
  });

  it('el límite de ingreso solo aplica a POST /api/auth/login', async () => {
    const ip = freshIp();
    for (let i = 0; i < 4; i++) {
      const res = await hit(app, ip, { url: '/api/auth/me' });
      // Sin token es 401 del guard, nunca 429: GET /auth/me pertenece al grupo general (límite 5).
      expect(res.statusCode).toBe(401);
    }
  });

  it('/api/public/* tiene su propio límite (4 en la prueba)', async () => {
    const ip = freshIp();
    for (let i = 0; i < 4; i++) {
      const res = await hit(app, ip, { method: 'POST', url: '/api/public/confirmations', payload: {} });
      expect(res.statusCode).not.toBe(429);
    }
    const limited = await hit(app, ip, { method: 'POST', url: '/api/public/confirmations', payload: {} });
    expect(limited.statusCode).toBe(429);
    expect(limited.json().code).toBe('rate_limited');
  });

  it('cada IP tiene su propio contador', async () => {
    const first = freshIp();
    const second = freshIp();
    for (let i = 0; i < 6; i++) {
      await hit(app, first);
    }
    expect((await hit(app, first)).statusCode).toBe(429);
    expect((await hit(app, second)).statusCode).toBe(200);
  });

  it('sin TRUST_PROXY ignora X-Forwarded-For (no se puede evadir el límite cambiándolo)', async () => {
    const proxyIp = freshIp();
    for (let i = 0; i < 5; i++) {
      const res = await hit(app, proxyIp, {
        url: '/api/health',
        headers: { 'x-forwarded-for': `198.51.100.${i + 1}` },
      });
      expect(res.statusCode).toBe(200);
    }
    const res = await hit(app, proxyIp, {
      url: '/api/health',
      headers: { 'x-forwarded-for': '198.51.100.99' },
    });
    expect(res.statusCode).toBe(429);
  });

  it('el 429 lleva cabeceras CORS para que la interfaz pueda leer el mensaje', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i++) {
      await hit(app, ip);
    }
    const limited = await hit(app, ip, {
      url: '/api/health',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('el 429 lleva las cabeceras de seguridad y el identificador de petición', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i++) {
      await hit(app, ip);
    }
    const limited = await hit(app, ip);
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['x-content-type-options']).toBe('nosniff');
    expect(limited.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('un cuerpo de más de bodyLimit se rechaza con 413', async () => {
    const small = await createTestApp({ module: 'app', bodyLimit: 1_024, rateLimit: { enabled: false } });
    try {
      const res = await small.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: SAME_ORIGIN,
        payload: { identifier: 'a'.repeat(4_000), password: 'ClaveIncorrecta1*' },
      });
      expect(res.statusCode).toBe(413);
    } finally {
      await small.close();
    }
  });
});

describe('TRUST_PROXY: la IP del cliente sale de X-Forwarded-For solo si el proxy es de confianza', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createTestApp({ module: 'health', trustProxy: ['10.0.0.0/8'] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('cuenta por cliente real cuando la petición llega desde un proxy de confianza', async () => {
    const proxy = randomPrivateIp();
    for (let i = 0; i < 5; i++) {
      const res = await hit(app, proxy, { url: '/api/health', headers: { 'x-forwarded-for': '198.51.100.7' } });
      expect(res.statusCode).toBe(200);
    }
    expect(
      (await hit(app, proxy, { url: '/api/health', headers: { 'x-forwarded-for': '198.51.100.7' } })).statusCode,
    ).toBe(429);
    // Otro cliente detrás del mismo proxy tiene su propio contador.
    expect(
      (await hit(app, proxy, { url: '/api/health', headers: { 'x-forwarded-for': '198.51.100.8' } })).statusCode,
    ).toBe(200);
  });

  it('ignora X-Forwarded-For cuando quien conecta no es un proxy de confianza', async () => {
    const stranger = freshIp();
    for (let i = 0; i < 5; i++) {
      await hit(app, stranger, { url: '/api/health', headers: { 'x-forwarded-for': `198.51.100.${100 + i}` } });
    }
    const res = await hit(app, stranger, { url: '/api/health', headers: { 'x-forwarded-for': '198.51.100.200' } });
    expect(res.statusCode).toBe(429);
  });
});

describe('Cabeceras de seguridad (SEG-11)', () => {
  it('API JSON: CSP none, sin marcos, sin referer y sin HSTS en desarrollo', async () => {
    const app = await createTestApp({ module: 'health', rateLimit: { enabled: false } });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      expect(res.statusCode).toBe(200);
      const csp = String(res.headers['content-security-policy']);
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("base-uri 'none'");
      expect(csp).toContain("form-action 'none'");
      expect(csp).not.toContain("'self'");
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['strict-transport-security']).toBeUndefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it('con producción envía Strict-Transport-Security', async () => {
    const app = await createTestApp({ module: 'health', hsts: true, rateLimit: { enabled: false } });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    } finally {
      await app.close();
    }
  });
});

@Controller('probe')
class ProbeController {
  private readonly logger = new Logger('Sonda');

  @Get()
  probe(): { ok: boolean } {
    this.logger.log('mensaje emitido dentro de la petición');
    return { ok: true };
  }
}

describe('Identificador de petición y registro estructurado (SEG-18)', () => {
  const lines: string[] = [];
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const logger = createRootLogger({ LOG_LEVEL: 'info' }, { write: (line: string) => void lines.push(line) });
    app = await createTestApp({
      module: 'health',
      rateLimit: { enabled: false },
      logger,
      extraControllers: [ProbeController],
    });
    // Test.compile() instala su propio registrador (solo errores): se reemplaza después.
    Logger.overrideLogger(new PinoNestLogger(logger));
  });

  afterEach(() => {
    lines.length = 0;
  });

  afterAll(async () => {
    await app.close();
    Logger.overrideLogger(false);
  });

  const parsed = (): Record<string, unknown>[] => lines.map((line) => JSON.parse(line) as Record<string, unknown>);

  it('genera un UUID cuando la petición no trae x-request-id y lo devuelve en la respuesta', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('conserva un x-request-id seguro y lo escribe en los registros de la petición', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { 'x-request-id': 'solicitud-de-prueba-0001' },
    });
    expect(res.headers['x-request-id']).toBe('solicitud-de-prueba-0001');
    const withId = parsed().filter((entry) => entry.reqId === 'solicitud-de-prueba-0001');
    expect(withId.length).toBeGreaterThanOrEqual(1);
  });

  it('descarta un x-request-id con caracteres o longitud peligrosos', async () => {
    for (const hostile of ['mal id con espacios', 'x'.repeat(300), 'a\tb\tc\tc\tc\tc\tc\tc']) {
      const res = await app.inject({ method: 'GET', url: '/api/health', headers: { 'x-request-id': hostile } });
      expect(res.headers['x-request-id']).not.toBe(hostile);
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });

  it('el Logger de Nest emite JSON con contexto e identificador de la petición en curso', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/probe',
      headers: { 'x-request-id': 'solicitud-de-sonda-0002' },
    });
    expect(res.statusCode).toBe(200);
    const probeLine = parsed().find((entry) => entry.msg === 'mensaje emitido dentro de la petición');
    expect(probeLine).toMatchObject({
      level: 'info',
      context: 'Sonda',
      reqId: 'solicitud-de-sonda-0002',
      service: 'bienestarpro-api',
    });
  });

  it('los registros de petición no incluyen cabeceras ni la cadena de consulta', async () => {
    await app.inject({
      method: 'GET',
      url: '/api/health?token=secreto-en-la-url',
      headers: { authorization: 'Bearer token-super-secreto', cookie: 'sid=cookie-super-secreta' },
    });
    const output = lines.join('\n');
    expect(output).not.toContain('token-super-secreto');
    expect(output).not.toContain('cookie-super-secreta');
    expect(output).not.toContain('secreto-en-la-url');
    expect(output).toContain('/api/health');
  });
});

const redisUrl = process.env.REDIS_URL;

describe.skipIf(!redisUrl)('Límites de uso con almacén Redis', () => {
  let app: NestFastifyApplication;
  let redis: IORedis;

  beforeAll(async () => {
    redis = new IORedis(redisUrl as string);
    app = await createTestApp({ module: 'health', rateLimit: { redisUrl } });
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  it('cuenta en Redis (compartido entre instancias) y limita igual', async () => {
    const ip = freshIp();
    await redis.del(`bienestarpro:rate-limit:global:${ip}`);
    for (let i = 0; i < 5; i++) {
      expect((await hit(app, ip)).statusCode).toBe(200);
    }
    expect((await hit(app, ip)).statusCode).toBe(429);
    expect(await redis.get(`bienestarpro:rate-limit:global:${ip}`)).toBe('6');
    const ttl = await redis.pttl(`bienestarpro:rate-limit:global:${ip}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(DEFAULT_RATE_LIMIT_WINDOW_SECONDS * 1000);
  });

  it('dos instancias de la API comparten el mismo contador', async () => {
    const second = await createTestApp({ module: 'health', rateLimit: { redisUrl } });
    try {
      const ip = freshIp();
      await redis.del(`bienestarpro:rate-limit:global:${ip}`);
      for (let i = 0; i < 3; i++) {
        await hit(app, ip);
      }
      for (let i = 0; i < 2; i++) {
        expect((await hit(second, ip)).statusCode).toBe(200);
      }
      expect((await hit(second, ip)).statusCode).toBe(429);
      expect((await hit(app, ip)).statusCode).toBe(429);
    } finally {
      await second.close();
    }
  });
});

describe('Si Redis no responde, el limitador deja pasar las peticiones y la API sigue viva', () => {
  it('no responde 500', async () => {
    // Puerto 1: nada escucha ahí.
    const app = await createTestApp({ module: 'health', rateLimit: { redisUrl: 'redis://127.0.0.1:1' } });
    try {
      for (let i = 0; i < 8; i++) {
        expect((await hit(app, freshIp())).statusCode).toBe(200);
      }
    } finally {
      await app.close();
    }
  }, 15_000);
});

describe('Valores por defecto documentados', () => {
  it('300 solicitudes por minuto por IP', () => {
    expect(DEFAULT_RATE_LIMIT_MAX).toBe(300);
    expect(DEFAULT_RATE_LIMIT_WINDOW_SECONDS).toBe(60);
  });
});
