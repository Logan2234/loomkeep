import { formatRuntime } from "#lib/ui/format.js";
import type {
  CreateSessionLike,
  CycleLike,
  SessionDomainAdapter,
  SessionLike,
  SessionSummaryLike,
  UpdateSessionLike,
} from "../session-domain";
import { localDateInput } from "../session-presentation";

/** The last seven days, as bars: what each adds up to, and how to say it. */
export interface SessionWeek {
  days: { date: string; value: number; label: string }[];
  /** The whole week's; null when it has none. */
  total: string | null;
}

/**
 * The week in pages for a book, in time for a game. A week holding more
 * sessions than the page read has only its time to show.
 */
export function sessionWeek<
  S extends SessionLike,
  C extends CycleLike,
  Sum extends SessionSummaryLike<S>,
  Create extends CreateSessionLike,
  Update extends UpdateSessionLike,
>(
  summary: Sum,
  amount: SessionDomainAdapter<S, C, Sum, Create, Update>["messages"]["amount"],
): SessionWeek {
  const byDay = new Map(summary.weekDays.map((day) => [day.date, 0]));
  let counted = 0;
  let sum = 0;

  if (amount) {
    for (const session of summary.items) {
      const date = localDateInput(new Date(session.occurredAt));
      const before = byDay.get(date);
      if (before === undefined) continue;
      const value = amount.of(session);
      byDay.set(date, before + value);
      sum += value;
      counted++;
    }
  }

  if (amount && counted > 0 && counted >= summary.weekSessions) {
    return {
      days: summary.weekDays.map(({ date }) => {
        const value = byDay.get(date)!;
        return { date, value, label: amount.label(value) };
      }),
      total: sum > 0 ? amount.label(sum) : null,
    };
  }

  return {
    days: summary.weekDays.map(({ date, durationMinutes }) => ({
      date,
      value: durationMinutes,
      label: formatRuntime(durationMinutes),
    })),
    total: summary.weekMinutes > 0 ? formatRuntime(summary.weekMinutes) : null,
  };
}
