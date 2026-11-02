import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SameOriginGuard } from './same-origin.guard';
import {
  SESSION_CLOCK,
  SESSION_CONFIG,
  readSessionConfig,
  systemSessionClock,
} from './session-config';
import { SessionsService } from './sessions.service';

/**
 * Sesiones con renovación rotativa (ADR-0021). Lo importan `AuthModule` (ingreso, renovación,
 * cierre, cambio de contraseña) y `UsersModule` (desactivar una cuenta o reiniciar su TOTP revoca
 * sus sesiones). Las pruebas sustituyen `SESSION_CONFIG` y `SESSION_CLOCK` con `overrideProvider`.
 */
@Module({
  imports: [AuditModule],
  providers: [
    { provide: SESSION_CONFIG, useFactory: () => readSessionConfig() },
    { provide: SESSION_CLOCK, useValue: systemSessionClock },
    SessionsService,
    SameOriginGuard,
  ],
  exports: [SessionsService, SESSION_CONFIG, SESSION_CLOCK, SameOriginGuard],
})
export class SessionsModule {}
