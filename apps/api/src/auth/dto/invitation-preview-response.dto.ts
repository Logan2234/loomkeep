export class InvitationPreviewResponseDto {
  /** Display name of whoever sent it — null once that account is deleted. */
  inviterName!: string | null;

  /** When set, the only address the account can be created with. */
  email!: string | null;
  expiresAt!: string;
}
