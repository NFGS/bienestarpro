import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export const JOURNEYS = ['manana', 'tarde', 'noche'] as const;

import { PaginationQueryDto } from '../../common/pagination.dto';

export class GroupQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn([...JOURNEYS])
  journey?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;
}

export class CreateGroupDto {
  @IsUUID()
  @ApiProperty()
  programId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(20)
  @ApiProperty()
  code!: string;

  @IsIn([...JOURNEYS])
  @ApiProperty()
  journey!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;
}

export class UpdateGroupDto {
  @IsOptional()
  @IsIn(['activa', 'inactiva'])
  status?: 'activa' | 'inactiva';

  @IsOptional()
  @IsIn([...JOURNEYS])
  journey?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;
}

export class AssignInstructorDto {
  @IsUUID()
  @ApiProperty()
  instructorId!: string;

  @IsIn(['director', 'instructor'])
  @ApiProperty()
  roleInGroup!: 'director' | 'instructor';
}
