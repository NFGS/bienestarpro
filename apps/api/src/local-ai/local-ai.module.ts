import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { JwtConfigModule } from '../auth/jwt-config.module';
import { CenterModulesModule } from '../center-modules/center-modules.module';
import { AiSidecarClient } from './ai-sidecar.client';
import { LocalAiController } from './local-ai.controller';
import { LocalAiService } from './local-ai.service';

@Module({
  imports: [AuditModule, JwtConfigModule, CenterModulesModule],
  controllers: [LocalAiController],
  providers: [LocalAiService, AiSidecarClient],
})
export class LocalAiModule {}
