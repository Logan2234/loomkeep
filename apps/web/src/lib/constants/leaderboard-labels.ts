import { m } from "#lib/paraglide/messages.js";
import type { SelectOption } from "#lib/types/select-option.js";
import { typedEntries } from "#lib/ui/object.js";
import type { LeaderboardPeriod } from "@loomkeep/shared/contracts";

export const LEADERBOARD_PERIOD_LABELS: Record<
  LeaderboardPeriod,
  () => string
> = {
  month: m.gamification_leaderboard_period_month,
  year: m.gamification_leaderboard_period_year,
  all: m.gamification_leaderboard_period_all,
};

export const leaderboardPeriodOptions = (): SelectOption<LeaderboardPeriod>[] =>
  typedEntries(LEADERBOARD_PERIOD_LABELS).map(([value, label]) => ({
    value,
    label: label(),
  }));
