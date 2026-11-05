import 'reflect-metadata';
import './config/env';
import { ValidationPipe } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { NestFactory } from '@nestjs/core';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { isProductionEnv, parseCorsOrigins } from './config/env.validation';
import { readHttpConfig } from './config/http-config';
import { DbService } from './db/db.module';
import { assertAppRoleIsRestricted } from './db/role-check';
import { configureHttp, createFastifyAdapter } from './http/bootstrap';
import { MetricsService } from './health/metrics.service';
import { getRootLogger } from './logging/logger';
import { PinoNestLogger } from './logging/nest-logger';

async function bootstrap(): Promise<void> {
  const production = isProductionEnv(process.env);
  const http = readHttpConfig(process.env, production);
  const logger = getRootLogger();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(http, logger),
    { logger: new PinoNestLogger(logger) },
  );
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({
    origin: parseCorsOrigins(
      process.env.CORS_ORIGINS ?? 'http://localhost:5173',
    ),
    // @fastify/cors por defecto solo permite GET,HEAD,POST: la interfaz usa
    // PUT, PATCH y DELETE (preferencias, ajustes, plantillas, asignaciones).
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  // Identificador de petición, cabeceras de seguridad y límites de uso: deben registrarse
  // antes que las rutas (los plugins solo cubren las rutas que se registran después).
  await configureHttp(app, http);
  app.enableShutdownHooks();

  if (production) {
    // Un superusuario o un rol con BYPASSRLS ignora el aislamiento entre centros: no se arranca.
    const role = await assertAppRoleIsRestricted(app.get(DbService).db);
    logger.info(
      { context: 'Bootstrap', role: role.roleName },
      'Rol de base de datos verificado: sin superusuario ni BYPASSRLS.',
    );
  }

  // La documentación no se publica en producción salvo habilitación explícita.
  if (!production || process.env.OPENAPI_ENABLED === 'true') {
    const openApi = new DocumentBuilder()
      .setTitle('BienestarPro API')
      .setDescription('Contrato HTTP de la API core (M4, M9, M2, M10, M6, M7, M8, M5, M11, M1 y M3).')
      .setVersion(process.env.npm_package_version ?? '0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, openApi);
    const fastify = app.getHttpAdapter().getInstance();
    const swaggerRequire = createRequire(__filename);
    const swaggerDir = dirname(
      swaggerRequire.resolve('swagger-ui-dist/package.json', {
        paths: [dirname(swaggerRequire.resolve('@nestjs/swagger/package.json'))],
      }),
    );
    const asset = (name: string): Buffer => readFileSync(join(swaggerDir, name));
    const css = asset('swagger-ui.css');
    const bundle = asset('swagger-ui-bundle.js');
    fastify.get('/api/docs-json', (_request, reply) => reply.send(document));
    fastify.get('/api/docs/swagger-ui.css', (_request, reply) =>
      reply.type('text/css; charset=utf-8').send(css),
    );
    fastify.get('/api/docs/swagger-ui-bundle.js', (_request, reply) =>
      reply.type('application/javascript; charset=utf-8').send(bundle),
    );
    fastify.get('/api/docs', (_request, reply) =>
      reply.type('text/html; charset=utf-8').send(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>BienestarPro API</title>
  <link rel="stylesheet" href="/api/docs/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/api/docs/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: '/api/docs-json', dom_id: '#swagger-ui', deepLinking: true });
  </script>
</body>
</html>`),
    );
  }

  const metrics = app.get(MetricsService, { strict: false });
  app.getHttpAdapter().getInstance().addHook('onResponse', (request, reply, done) => {
    metrics.record(
      request.method,
      request.routeOptions?.url ?? request.url.split('?')[0] ?? request.url,
      reply.statusCode,
      reply.elapsedTime,
    );
    done();
  });

  await app.listen(http.port, http.host);
}

bootstrap().catch((error: unknown) => {
  getRootLogger()
    .child({ context: 'Bootstrap' })
    .fatal({ err: error }, 'No se pudo iniciar la API.');
  process.exit(1);
});
