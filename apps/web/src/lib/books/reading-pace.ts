import { m } from "#lib/paraglide/messages.js";
import { formatNumber } from "#lib/ui/format.js";

const WEEKS = 52;
const MONTHS = 12;
const DAYS = 365;

/** What a year's goal asks for, said as a habit: "One book a month." */
export function readingPace(target: number): string {
  if (target >= WEEKS) {
    const weekly = Math.round((target / WEEKS) * 10) / 10;
    return weekly === 1
      ? m.reading_goal_pace_weekly()
      : m.reading_goal_pace_many_weekly({ count: formatNumber(weekly) });
  }

  if (target === MONTHS) return m.reading_goal_pace_monthly();
  if (target > MONTHS)
    return m.reading_goal_pace_days({ count: Math.round(DAYS / target) });
  if (target === 1) return m.reading_goal_pace_yearly();

  return m.reading_goal_pace_months({
    count: formatNumber(Math.round((MONTHS / target) * 10) / 10),
  });
}
