import type { SecurityEventType } from "@loomkeep/shared/enums";

export class SecurityEventResponseDto {
  id!: string;
  type!: SecurityEventType;

  /** Null once the account has since been deleted (USER_DELETED itself, or any earlier event on it). */
  userId!: string | null;

  /** For LOGIN_FAILED, the string actually typed. Otherwise derived from the linked account's current email — null once the account is deleted. */
  identifier!: string | null;

  /** Free-form context, e.g. the old → new email on an EMAIL_CHANGED event. */
  detail!: string | null;
  userAgent!: string | null;
  createdAt!: string;
}
