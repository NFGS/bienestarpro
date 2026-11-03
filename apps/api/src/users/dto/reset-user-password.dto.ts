import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetUserPasswordDto {
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}
