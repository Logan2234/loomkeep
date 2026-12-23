/** Whether a season, or one of its decorations, is on that day. */
export type Period = (date: Date) => boolean;

/**
 * Every year from one "MM-DD" to another, both included, on the viewer's own
 * calendar; an end before the start runs into the next year. A movable feast
 * writes its own `Period`.
 */
export function between(from: string, to: string): Period {
  return (date) => {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = `${month}-${String(date.getDate()).padStart(2, "0")}`;
    return from <= to ? day >= from && day <= to : day >= from || day <= to;
  };
}
