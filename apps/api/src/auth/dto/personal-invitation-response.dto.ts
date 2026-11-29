/** A member's own sign-up link (SOC-02), reusable until renewed. */
export class PersonalInvitationResponseDto {
  url!: string;

  /** Accounts created through it, across renewals. */
  joinedCount!: number;
}
