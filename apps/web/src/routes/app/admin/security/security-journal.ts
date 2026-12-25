import type { SecurityEventDto } from "#lib/api/generated/contracts.js";

/** One line of the journal: an event, or the same failure tried again. */
export interface JournalLine {
  /** Newest first. */
  events: SecurityEventDto[];
}

export interface JournalDay {
  /** Local midnight, as `Date.toDateString()` gives it. */
  day: string;
  lines: JournalLine[];
}

/** Repeated attempts say one thing; any other event stands on its own. */
const REPEATS: ReadonlySet<SecurityEventDto["type"]> = new Set([
  "LOGIN_FAILED",
]);

/** Events as they come, newest first, by local day and with repeats folded. */
export function securityJournal(events: SecurityEventDto[]): JournalDay[] {
  const days: JournalDay[] = [];

  for (const event of events) {
    const day = new Date(event.createdAt).toDateString();
    let current = days.at(-1);

    if (current?.day !== day) {
      current = { day, lines: [] };
      days.push(current);
    }

    const above = current.lines.at(-1);
    const previous = above?.events[0];
    if (
      above &&
      previous?.type === event.type &&
      previous.identifier === event.identifier &&
      REPEATS.has(event.type)
    )
      above.events.push(event);
    else current.lines.push({ events: [event] });
  }

  return days;
}
