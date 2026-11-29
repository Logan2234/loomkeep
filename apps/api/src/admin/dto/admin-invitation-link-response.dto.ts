import { AdminInvitationResponseDto } from "./admin-invitation-response.dto";

/**
 * Returned on creation and renewal only: the raw link exists nowhere else
 * (the database keeps its hash), so this is the one chance to copy it.
 */
export class AdminInvitationLinkResponseDto {
  invitation!: AdminInvitationResponseDto;
  url!: string;

  /** Whether the link was mailed — false without an email or without SMTP. */
  emailed!: boolean;
}
