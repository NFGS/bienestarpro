import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/** Cuerpo de `PUT /api/centers/:id/modules/:key`. */
export class SetModuleEnabledDto {
  @IsBoolean()
  @ApiProperty()
  enabled!: boolean;
}
