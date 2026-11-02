import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

const STATUSES = ['disponible', 'mantenimiento', 'baja'] as const;
const BORROWER_TYPES = ['aprendiz', 'instructor', 'funcionario', 'visitante'] as const;

export class CreateEquipmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateEquipmentStatusDto {
  @IsIn(STATUSES)
  status!: (typeof STATUSES)[number];
}

export class CreateLoanDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  borrowerName!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(20)
  borrowerDocument!: string;

  @IsIn(BORROWER_TYPES)
  borrowerType!: (typeof BORROWER_TYPES)[number];

  @IsOptional()
  @IsISO8601()
  dueAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
