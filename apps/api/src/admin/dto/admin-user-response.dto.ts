import type { AdminUserSecondFactor } from "@loomkeep/shared/contracts";
import type {
  AccountDeletionReason,
  Domain,
  Plan,
  Role,
} from "@loomkeep/shared/enums";

export class AdminUserInvitationResponseDto {
  label!: string | null;

  /** Display name of whoever minted it — null once that account is deleted. */
  createdByName!: string | null;
}

export class AdminUserLibraryCountsResponseDto {
  media!: number;
  games!: number;
  books!: number;
  music!: number;
  podcasts!: number;
}

export class AdminUserResponseDto {
  id!: string;
  email!: string;
  username!: string;
  displayName!: string;
  avatarUrl!: string | null;
  emailVerified!: boolean;
  role!: Role;

  /** Paid tier (docs/adr/0001-open-core-agpl.md) — set from this same panel. A premium grant past its end reads FREE. */
  plan!: Plan;

  /** When the premium grant ends, null for FREE or a grant with no end. */
  planExpiresAt!: string | null;
  createdAt!: string;

  /** `User.lastActiveAt` — bumped on register/login/refresh, null if never signed in. */
  lastActiveAt!: string | null;

  /** Set once the inactivity reminder email has been sent, null otherwise. */
  inactivityWarningSentAt!: string | null;

  /** End of a moderation suspension still in force, null otherwise. */
  suspendedUntil!: string | null;

  /** When the account's self-requested deletion is due, null when none is scheduled. */
  deletionScheduledFor!: string | null;

  /** The reason picked when asking for the deletion, null when none was given or none is scheduled. */
  deletionReason!: AccountDeletionReason | null;

  /** Total XP (`UserScore`), 0 before any gain. */
  xp!: number;

  /** The invitation this account signed up through — null for an open registration. */
  invitation!: AdminUserInvitationResponseDto | null;

  /** Works saved per domain; films, series and anime count as MEDIA. */
  libraryCounts!: AdminUserLibraryCountsResponseDto;
  enabledDomains!: Domain[];

  /** Second factors set up, all three counted: an app code, an emailed code, a passkey. */
  secondFactors!: AdminUserSecondFactor[];

  /** Whether the welcome tour was finished or skipped to the end. */
  onboarded!: boolean;

  /** Whether the account has the app open somewhere right now. */
  online!: boolean;
}
