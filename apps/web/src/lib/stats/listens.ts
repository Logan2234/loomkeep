import type { ChartDatum } from "#lib/types/chart.js";
import { formatMonth } from "#lib/ui/format.js";

interface MonthCount {
  /** `YYYY-MM`. */
  month: string;
  count: number;
}

/** The last `length` months, this one included, the empty ones too. */
export function listensPerMonth(
  listens: MonthCount[],
  length: number,
  now = new Date(),
): ChartDatum[] {
  const counts = new Map(listens.map((b) => [b.month, b.count]));
  return Array.from({ length }, (_, i) => {
    const month = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (length - 1) + i, 1),
    )
      .toISOString()
      .slice(0, 7);
    return { label: formatMonth(month), value: counts.get(month) ?? 0 };
  });
}

/** Every year with a listen, in order. */
export function listensPerYear(listens: MonthCount[]): ChartDatum[] {
  const counts = new Map<string, number>();

  for (const { month, count } of listens) {
    const year = month.slice(0, 4);
    counts.set(year, (counts.get(year) ?? 0) + count);
  }

  return [...counts].map(([label, value]) => ({ label, value }));
}
