import { IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResetUserPasswordDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  @ApiProperty()
  reason!: string;
}
