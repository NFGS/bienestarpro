import { IsBoolean } from 'class-validator';

/** Cuerpo de `PUT /api/centers/:id/modules/:key`. */
export class SetModuleEnabledDto {
  @IsBoolean()
  enabled!: boolean;
}
