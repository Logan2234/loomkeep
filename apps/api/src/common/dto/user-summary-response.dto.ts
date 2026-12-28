import type { ProfileAccess } from "@loomkeep/shared/enums";

/** Minimal identity of a user, for lists (followers, following, requests). */
export class UserSummaryResponseDto {
  id!: string;
  username!: string;
  displayName!: string;
  profileAccess!: ProfileAccess;

  /**
   * Path to the uploaded profile picture (see `UserDto.avatarUrl`), or null
   * for the identicon fallback. Always null when `anonymized` — a real photo
   * would deanonymize a Figurant.
   */
  avatarUrl!: string | null;

  /**
   * Set when this identity was swapped for a Figurant's derived pseudonym
   * (comment/review authorship) — `username` is then empty and `displayName`
   * holds the pseudo, never the real one. Absent/false everywhere else.
   */
  anonymized?: boolean;

  /**
   * An administrator of this instance, for the badge next to their name. Only
   * set on a conversation's peer.
   */
  isAdmin?: boolean;

  /**
   * Total XP, for the small level pastille shown next to a pseudo (reviews,
   * comments, profile). Only populated where the caller actually computes
   * it; the level itself is derived client-side via `levelProgress()`. Never
   * set for an anonymized (Figurant) author.
   */
  xp?: number;
}
