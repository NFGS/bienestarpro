import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { AVAILABLE_MODULE_KEYS, MODULE_CATALOG_TOKEN, readAvailableModuleKeys } from './available-modules';
import { CenterModulesController } from './center-modules.controller';
import { CenterModulesService } from './center-modules.service';
import { MODULE_CATALOG } from './module-catalog';

/**
 * Registro de módulos activables por centro (ADR-0019).
 *
 * Los módulos que usen `@ModuleGate` con `ModuleEnabledGuard` importan este módulo: el guard se
 * resuelve en el contexto del controlador y necesita `CenterModulesService`. No es global a
 * propósito: un `imports` olvidado falla al arrancar, no en silencio.
 */
@Module({
  imports: [AuditModule, JwtConfigModule],
  controllers: [CenterModulesController],
  providers: [
    CenterModulesService,
    { provide: AVAILABLE_MODULE_KEYS, useFactory: () => readAvailableModuleKeys(process.env) },
    { provide: MODULE_CATALOG_TOKEN, useValue: MODULE_CATALOG },
  ],
  exports: [CenterModulesService],
})
export class CenterModulesModule {}
