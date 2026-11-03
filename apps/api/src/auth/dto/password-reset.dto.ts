import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(160)
  @ApiProperty()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  @ApiProperty()
  token!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  @ApiProperty()
  newPassword!: string;
}
