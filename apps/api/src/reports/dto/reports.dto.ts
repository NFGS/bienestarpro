import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const JOURNEY_VALUES = ['manana', 'tarde', 'noche'] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * CU-34 a CU-36 — RF-40 a RF-42: filtros compartidos de informes.
 * Las fechas son días calendario ISO (zona Bogotá) y `groupId` filtra por ficha.
 */
export class ReportFiltersDto {
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'from debe tener formato YYYY-MM-DD' })
  from?: string;

  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'to debe tener formato YYYY-MM-DD' })
  to?: string;

  @IsOptional()
  @IsIn(JOURNEY_VALUES)
  journey?: (typeof JOURNEY_VALUES)[number];

  @IsOptional()
  @IsUUID()
  groupId?: string;
}

/** Informe consolidado por periodo (semana lunes–domingo o mes calendario). */
export class ConsolidatedQueryDto extends ReportFiltersDto {
  @IsIn(['semanal', 'mensual'])
  @ApiProperty()
  period!: 'semanal' | 'mensual';

  /** Día contenido en el periodo a informar; por defecto, hoy (Bogotá). */
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date debe tener formato YYYY-MM-DD' })
  date?: string;
}

/** Exportación del informe consolidado en XLSX o PDF (CU-35, FL-3). */
export class ExportQueryDto extends ConsolidatedQueryDto {
  @IsIn(['xlsx', 'pdf'])
  @ApiProperty()
  format!: 'xlsx' | 'pdf';
}

/** Exportación de la planilla de un evento en XLSX o PDF (CU-34, FL-3). */
export class PlanillaExportQueryDto {
  @IsIn(['xlsx', 'pdf'])
  @ApiProperty()
  format!: 'xlsx' | 'pdf';
}
