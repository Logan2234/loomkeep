import { m } from "#lib/paraglide/messages.js";
import type { SelectOption } from "#lib/types/select-option.js";
import type { SessionDomain } from "@loomkeep/shared/contracts";
import type { BookStatus, GameStatus } from "@loomkeep/shared/enums";
import { canPause, isSetAside } from "@loomkeep/shared/rules";

const WEEK_DAYS = 7;
const MONTH_DAYS = 30;
const DAY_MS = 86_400_000;

const IDLE: Record<
  SessionDomain,
  Record<"weeks" | "months", (of: { count: number }) => string>
> = {
  GAMES: {
    weeks: m.library_idle_play_weeks,
    months: m.library_idle_play_months,
  },
  BOOKS: {
    weeks: m.library_idle_read_weeks,
    months: m.library_idle_read_months,
  },
};

/** "5 weeks without playing", for a game or a book in progress left alone. */
export function idleLabel(
  domain: SessionDomain,
  entry: { status: GameStatus | BookStatus; lastSessionAt: string | null },
  now = new Date(),
): string | null {
  const active = domain === "GAMES" ? "PLAYING" : "READING";
  if (!isSetAside(entry, active, now)) return null;

  const days = Math.floor(
    (now.getTime() - new Date(entry.lastSessionAt!).getTime()) / DAY_MS,
  );
  // Always several: it starts at 30 days, and turns to months at two.
  return days < 2 * MONTH_DAYS
    ? IDLE[domain].weeks({ count: Math.floor(days / WEEK_DAYS) })
    : IDLE[domain].months({ count: Math.floor(days / MONTH_DAYS) });
}

/** The statuses a game or a book can be given, without a pause it can't take. */
export const pausableChoices = <S extends GameStatus | BookStatus>(
  options: SelectOption<S>[],
  current: S,
): SelectOption<S>[] =>
  options.filter(({ value }) => value !== "PAUSED" || canPause(current));

/** What pausing a selection would touch. */
export const pauseHint = (
  picked: { eligible: number; count: number } | null,
): string =>
  !picked?.eligible
    ? m.library_bulk_pause_only()
    : picked.eligible === 1
      ? m.library_bulk_eligible_one({ count: picked.count })
      : m.library_bulk_eligible(picked);
