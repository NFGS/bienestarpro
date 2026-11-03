import { ApiProperty } from '@nestjs/swagger';

export class CenterResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  region!: string;

  @ApiProperty({ type: String, nullable: true, example: 'CCYT' })
  code!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;
}
