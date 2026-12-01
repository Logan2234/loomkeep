import type {
  QuotaWindow,
  ServiceArea,
  ServiceProbeFailure,
} from "@loomkeep/shared/contracts";

export class ServiceStatusLimitResponseDto {
  max!: number;
  window!: QuotaWindow;
}

/** The verified license key, on the "license" service. */
export class LicenseStatusResponseDto {
  /** Who the key was issued to (LicensePayload#licensee). */
  licensee!: string;

  /** ISO datetime. */
  expiresAt!: string;

  /** Self-host key: every account of the instance is premium. */
  instanceWide!: boolean;

  /** Still before `expiresAt`, or within its grace period. */
  current!: boolean;
}

/** How many of a multi-key service's keys are set. */
export class ServiceStatusPartialResponseDto {
  configured!: number;
  total!: number;
}

export class ServiceStatusItemResponseDto {
  /** Stable identifier, e.g. "tmdb". */
  key!: string;

  /** Human label, e.g. "TMDB". */
  label!: string;
  area!: ServiceArea;

  /**
   * Whether the app hard-fails for its area without this service. `false` for
   * optional enrichers (OMDb ratings) and keyless fallbacks (AniList).
   */
  required!: boolean;

  /** Its API key/credentials are present in the environment. */
  configured!: boolean;

  /**
   * Live probe result: `true`/`false` when probed, `null` when not probed
   * (unconfigured, or nothing cheap to ping).
   */
  reachable!: boolean | null;

  /** Short human note (missing key, HTTP status, error reason…). */
  detail?: string;

  /** Generic reason for a failure, translated by the client. */
  failure?: ServiceProbeFailure;

  /** Round-trip time of the live probe, in ms. Absent when not probed. */
  latencyMs?: number;

  /** Where to obtain the missing key/credentials, shown when `!configured`. */
  keyUrl?: string;

  /** Calls recorded today (UTC). Absent for services with no call-based quota (e.g. webPush). */
  today?: number;

  /** Calls recorded this calendar month (UTC). Absent alongside `today`. */
  thisMonth?: number;

  /** Documented free-tier quota, when publicly known; absent otherwise. */
  limit?: ServiceStatusLimitResponseDto;

  /** `today` or `thisMonth` (matching `limit.window`) relative to `limit.max`, as a percentage. Present only when `limit` is set. */
  percentUsed?: number;

  /**
   * Planned-but-unbuilt provider (podcasts, board games): shown with a "Bientôt"
   * badge and never probed. When set, `configured`/`reachable` are meaningless.
   */
  comingSoon?: boolean;

  /** Present only for the "license" service, once a key is set and verified. */
  license?: LicenseStatusResponseDto;

  /**
   * For a service backed by several independent keys rather than one (e.g.
   * Healthchecks.io: one ping URL per scheduled job) — how many are set, out
   * of how many exist. `configured` is then `partial.configured > 0`.
   */
  partial?: ServiceStatusPartialResponseDto;
}

export class ServiceStatusListResponseDto {
  services!: ServiceStatusItemResponseDto[];

  /** When the probes ran (ISO 8601). */
  checkedAt!: string;
}
