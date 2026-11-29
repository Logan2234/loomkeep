import type { SecurityEventType } from "@loomkeep/shared/enums";

/** One entry of the account's own security history, in the settings. */
export class AccountSecurityEventResponseDto {
  id!: string;
  type!: SecurityEventType;

  /** Language-neutral context: the old → new email, a security key's name. */
  detail!: string | null;

  /** Null when unknown, e.g. on events recorded before IPs were kept. */
  ip!: string | null;
  userAgent!: string | null;
  createdAt!: string;
}
