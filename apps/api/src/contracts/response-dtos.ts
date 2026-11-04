import { ApiProperty } from '@nestjs/swagger';

/** Contratos de respuesta compartidos para la documentación OpenAPI (sin lógica de dominio). */

export class SurveySegmentResponseDto {
  @ApiProperty() segmentType!: string;
  @ApiProperty() segmentValue!: string;
}

export class SurveyOptionResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
}

export class SurveyQuestionResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() text!: string;
  @ApiProperty() type!: string;
  @ApiProperty() required!: boolean;
  @ApiProperty({ nullable: true, type: Number }) scaleMin!: number | null;
  @ApiProperty({ nullable: true, type: Number }) scaleMax!: number | null;
  @ApiProperty({ type: () => [SurveyOptionResponseDto] })
  options!: SurveyOptionResponseDto[];
}

export class SurveyResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() anonymous!: boolean;
  @ApiProperty() status!: string;
  @ApiProperty() minResponses!: number;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty() questionCount!: number;
  @ApiProperty() totalResponses!: number;
  @ApiProperty({ type: () => [SurveySegmentResponseDto] })
  segments!: SurveySegmentResponseDto[];
}

export class SurveyDetailResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() anonymous!: boolean;
  @ApiProperty() status!: string;
  @ApiProperty() minResponses!: number;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty() totalResponses!: number;
  @ApiProperty({ type: () => [SurveySegmentResponseDto] })
  segments!: SurveySegmentResponseDto[];
  @ApiProperty({ type: () => [SurveyQuestionResponseDto] })
  questions!: SurveyQuestionResponseDto[];
}

export class AvailableSurveyResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() anonymous!: boolean;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty() answered!: boolean;
  @ApiProperty({ type: () => [SurveyQuestionResponseDto] })
  questions!: SurveyQuestionResponseDto[];
}

export class MeetingInviteeResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() inviteeType!: string;
  @ApiProperty() inviteeId!: string;
  @ApiProperty() rsvpStatus!: string;
  @ApiProperty({ nullable: true, type: String }) respondedAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) name!: string | null;
  @ApiProperty({ nullable: true, type: String }) email!: string | null;
  @ApiProperty({ nullable: true, type: String }) groupCode!: string | null;
}

export class MeetingCommitmentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() text!: string;
  @ApiProperty() done!: boolean;
}

export class MeetingMinutesResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() meetingId!: string;
  @ApiProperty() topics!: string;
  @ApiProperty({ type: [String] }) attendees!: string[];
  @ApiProperty({ type: () => [MeetingCommitmentResponseDto] })
  commitments!: MeetingCommitmentResponseDto[];
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

export class MeetingResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() startsAt!: string;
  @ApiProperty({ nullable: true, type: String }) endsAt!: string | null;
  @ApiProperty() location!: string;
  @ApiProperty() status!: string;
  @ApiProperty() organizerId!: string;
  @ApiProperty({ nullable: true, type: String }) organizerName!: string | null;
  @ApiProperty({ nullable: true, type: String }) reminderAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) reminderSentAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty() inviteesTotal!: number;
  @ApiProperty() groupsTotal!: number;
  @ApiProperty() confirmed!: number;
  @ApiProperty() pending!: number;
  @ApiProperty() rejected!: number;
  @ApiProperty() hasMinutes!: boolean;
}

export class MeetingDetailResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() startsAt!: string;
  @ApiProperty({ nullable: true, type: String }) endsAt!: string | null;
  @ApiProperty() location!: string;
  @ApiProperty() status!: string;
  @ApiProperty() organizerId!: string;
  @ApiProperty({ nullable: true, type: String }) organizerName!: string | null;
  @ApiProperty({ nullable: true, type: String }) reminderAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) reminderSentAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ nullable: true, type: String }) myRsvpStatus!: string | null;
  @ApiProperty({ type: () => [MeetingInviteeResponseDto] })
  invitees!: MeetingInviteeResponseDto[];
  @ApiProperty({ nullable: true, type: () => MeetingMinutesResponseDto })
  minutes!: MeetingMinutesResponseDto | null;
  @ApiProperty() minutesRevisions!: number;
}

export class InvitedMeetingResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() startsAt!: string;
  @ApiProperty({ nullable: true, type: String }) endsAt!: string | null;
  @ApiProperty() location!: string;
  @ApiProperty() status!: string;
  @ApiProperty() myRsvpStatus!: string;
  @ApiProperty() hasMinutes!: boolean;
}

export class PublicationSegmentResponseDto {
  @ApiProperty() segmentType!: string;
  @ApiProperty() segmentValue!: string;
}

export class PublicationTotalsResponseDto {
  @ApiProperty() views!: number;
  @ApiProperty() reads!: number;
  @ApiProperty() clicks!: number;
}

export class PublicationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() title!: string;
  @ApiProperty() content!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) publishedAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: () => [PublicationSegmentResponseDto] })
  segments!: PublicationSegmentResponseDto[];
  @ApiProperty({ required: false, type: () => PublicationTotalsResponseDto })
  totals?: PublicationTotalsResponseDto;
}

export class EquipmentLoanSummaryResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() borrowerName!: string;
  @ApiProperty() borrowerDocument!: string;
  @ApiProperty() borrowerType!: string;
  @ApiProperty() loanedAt!: string;
  @ApiProperty({ nullable: true, type: String }) dueAt!: string | null;
  @ApiProperty() overdue!: boolean;
}

export class EquipmentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty() status!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ nullable: true, type: () => EquipmentLoanSummaryResponseDto })
  loan!: EquipmentLoanSummaryResponseDto | null;
}

export class EquipmentLoanResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() equipmentId!: string;
  @ApiProperty() equipmentCode!: string;
  @ApiProperty() equipmentName!: string;
  @ApiProperty() borrowerName!: string;
  @ApiProperty() borrowerDocument!: string;
  @ApiProperty() borrowerType!: string;
  @ApiProperty() loanedAt!: string;
  @ApiProperty({ nullable: true, type: String }) dueAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) returnedAt!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) notes!: string | null;
  @ApiProperty() overdue!: boolean;
}

export class NotificationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty({ nullable: true, type: String }) recipientName!: string | null;
  @ApiProperty({ nullable: true, type: String }) recipientEmail!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) channelEffective!: string | null;
  @ApiProperty() attempts!: number;
  @ApiProperty({ nullable: true, type: String }) lastError!: string | null;
  @ApiProperty() createdAt!: string;
}

export class AiDocumentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ nullable: true, type: String }) sourceName!: string | null;
  @ApiProperty() sourceType!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty() version!: number;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty() chunks!: number;
}
