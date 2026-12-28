/**
 * Which section of the achievements screen an entry belongs to. "secret" is
 * deliberately NOT one of these — it is an orthogonal trait (`secret` below),
 * so a secret achievement still carries a real family and shows, masked, in
 * its own section.
 */
export type AchievementFamily =
  | "volume"
  | "ritual"
  | "exploration"
  | "completion"
  | "seasonal"
  | "social"
  | "account"
  | "misc";

/**
 * Explicit tier of one entry of a tiered family. Never derived by parsing a
 * key's suffix — the registry declares it.
 */
export type AchievementTier = "bronze" | "silver" | "gold" | "platinum";

/**
 * How many badges a showcase can hold at once. Shared so the API's
 * validation and the web's "equip" button disabled-state agree on the same
 * number without either hardcoding it.
 */
export const MAX_EQUIPPED_BADGES = 3;

export const LEADERBOARD_SCOPES = ["global", "friends"] as const;
export type LeaderboardScope = (typeof LEADERBOARD_SCOPES)[number];

/**
 * Calendar window a leaderboard sums live from the XP ledger, using the
 * server's clock rather than a snapshot table — or `all`, every XP ever
 * earned, read from the materialised total instead.
 */
export const LEADERBOARD_PERIODS = ["month", "year", "all"] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];
