import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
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

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serial?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  ownerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ownerDocument?: string;

  @IsOptional()
  @IsIn(BORROWER_TYPES)
  ownerType?: (typeof BORROWER_TYPES)[number];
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

export class CreateKioskEntryDto {
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serial?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  ownerName!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(20)
  ownerDocument!: string;

  @IsIn(BORROWER_TYPES)
  ownerType!: (typeof BORROWER_TYPES)[number];

  @IsUUID()
  entryClientUuid!: string;

  @IsOptional()
  @IsISO8601()
  enteredAt?: string;
}

export class CreateKioskExitDto {
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  serial?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ownerDocument?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsUUID()
  exitClientUuid!: string;

  @IsOptional()
  @IsISO8601()
  exitedAt?: string;
}

export class UpsertVisitorDto {
  @IsString()
  @MinLength(4)
  @MaxLength(20)
  document!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsISO8601()
  consentAt!: string;
}


export class ChangeEquipmentOwnerDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  ownerName!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(20)
  ownerDocument!: string;

  @IsIn(BORROWER_TYPES)
  ownerType!: (typeof BORROWER_TYPES)[number];

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
