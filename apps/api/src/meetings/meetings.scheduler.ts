import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { errorSummary, serializeError } from '../logging/sanitize';
import { MeetingsService } from './meetings.service';

/**
 * RF-38: planificador de recordatorios de reuniones. Corre sin contexto de
 * centro: reclama los recordatorios vencidos (claim atómico SECURITY DEFINER)
 * y los encola por el hub. En pruebas se desactiva con
 * MEETINGS_SCHEDULER_ENABLED=false y se invoca `runReminders()` explícito.
 */
@Injectable()
export class MeetingsScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MeetingsScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly meetings: MeetingsService) {}

  onModuleInit(): void {
    const autoStart = process.env.MEETINGS_SCHEDULER_ENABLED !== 'false';
    if (!autoStart) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, 30_000);
    setTimeout(() => {
      void this.tick();
    }, 2_000);
  }

  /** Una pasada del planificador: un fallo se registra (sin parámetros de consulta) y no detiene el temporizador. */
  private async tick(): Promise<void> {
    try {
      await this.runReminders();
    } catch (error) {
      this.logger.error(
        `Falló la pasada de recordatorios de reuniones: ${errorSummary(error)}`,
        serializeError(error).stack,
      );
    }
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * Público para pruebas: ejecuta una pasada de recordatorios. `options.centerIds` la limita a esos
   * centros (ver `MeetingsService.runReminders`); el temporizador la llama sin opciones.
   */
  async runReminders(options: { centerIds?: readonly string[] } = {}): Promise<number> {
    return this.meetings.runReminders(options);
  }
}
