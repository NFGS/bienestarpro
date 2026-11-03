import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class EventGroupResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) groupId!: string;
  @ApiProperty() groupCode!: string;
  @ApiProperty() calculatedQuota!: number;
  @ApiProperty({ type: Number, nullable: true }) adjustedQuota!: number | null;
}

export class EventResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() journey!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional() planned?: number;
  @ApiPropertyOptional({ type: Object, additionalProperties: { type: 'number' } })
  participantsByStatus?: Record<string, number>;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  confirmationDeadline!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  cafeteriaPreparedAt!: string | null;
  @ApiProperty({ type: Object, nullable: true })
  closeSummary!: Record<string, unknown> | null;
}

export class EventDetailResponseDto extends EventResponseDto {
  @ApiProperty({ type: [EventGroupResponseDto] })
  groups!: EventGroupResponseDto[];

  @ApiProperty() deliveriesTotal!: number;
}
