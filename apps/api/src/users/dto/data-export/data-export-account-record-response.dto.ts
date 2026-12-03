import type { AccountDeletionReason } from "@loomkeep/shared/enums";
import type { DataExportAccountRecord } from "../../../account/data-export.types";

export class DataExportAvatarResponseDto {
  /**
   * The image's format.
   * @example "image/webp"
   */
  mimeType!: string;

  /**
   * The image itself, base64-encoded.
   * @example "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA="
   */
  base64!: string;
}

export class DataExportPendingEmailChangeResponseDto {
  /**
   * The address asked for.
   * @example "alice@new.example"
   */
  newEmail!: string;

  /**
   * When the confirmation code stops working.
   * @example "2026-10-04T00:00:00.000Z"
   */
  expiresAt!: string;
}

export class DataExportInvitationResponseDto {
  /**
   * The label the inviter gave it.
   * @example "Club ciné"
   */
  label!: string | null;

  /**
   * Who sent it.
   * @example "Logan"
   */
  invitedBy!: string | null;
}

export class DataExportAccountRecordResponseDto implements DataExportAccountRecord {
  /**
   * When the terms of service were last accepted.
   * @example "2026-03-14T09:26:53.000Z"
   */
  termsAcceptedAt!: string | null;

  /**
   * When the account holder certified being old enough to sign up.
   * @example "2026-03-14T09:26:53.000Z"
   */
  ageCertifiedAt!: string | null;

  /**
   * When the newsletter was opted into, if it was.
   * @example "2026-04-02T18:10:00.000Z"
   */
  newsletterOptInAt!: string | null;

  /**
   * When the newsletter was last opted out of, if it was.
   * @example "2026-06-12T08:30:00.000Z"
   */
  newsletterOptOutAt!: string | null;

  /**
   * Last activity on the account.
   * @example "2026-09-30T21:00:00.000Z"
   */
  lastActiveAt!: string | null;

  /**
   * End of a moderation suspension, if one is running.
   * @example "2026-10-10T00:00:00.000Z"
   */
  suspendedUntil!: string | null;

  /**
   * Achievement badges shown on the profile.
   * @example ["first_review"]
   */
  equippedBadgeKeys!: string[];

  /**
   * What was written after picking "Other" for how you heard of Loomkeep.
   * @example "A podcast"
   */
  acquisitionSourceOther!: string | null;

  /** The profile photo, when one was uploaded. */
  avatar!: DataExportAvatarResponseDto | null;

  /** An email change asked for and not confirmed yet. */
  pendingEmailChange!: DataExportPendingEmailChangeResponseDto | null;

  /** The invitation the account signed up with. */
  invitation!: DataExportInvitationResponseDto | null;

  /**
   * Signs in with a passkey alone, without its password.
   * @example false
   */
  passwordlessEnabled!: boolean;

  /**
   * When a deletion asked for is due, if one is scheduled.
   * @example "2026-12-15T00:00:00.000Z"
   */
  deletionScheduledFor!: string | null;

  /**
   * Why the deletion was asked for, as chosen then.
   * @example "NOT_USING"
   */
  deletionReason!: AccountDeletionReason | null;
}
