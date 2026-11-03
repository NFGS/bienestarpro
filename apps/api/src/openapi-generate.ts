/** Genera packages/contracts/openapi.json. Se ejecuta desde dist, con metadatos de decoradores. */
import './openapi-env';
import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function main(): Promise<void> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
    logger: false,
  });
  app.setGlobalPrefix('api');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('BienestarPro API')
      .setDescription('Contrato HTTP de la API core de BienestarPro.')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build(),
  );
  const target = resolve(__dirname, '../../../packages/contracts/openapi.json');
  writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  process.stdout.write(`OpenAPI escrito en ${target}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
