import type { AccountSecurityEventDto } from "#lib/api/generated/contracts.js";

/** Refused sign-ins in a row from one place count as one line. */
export type ActivityRow =
  | { kind: "event"; event: AccountSecurityEventDto }
  | { kind: "refused"; events: AccountSecurityEventDto[] };

export interface ActivityDay {
  /** The local day, to name it and to key it. */
  day: Date;
  rows: ActivityRow[];
}

const startOfDay = (iso: string): Date => {
  const day = new Date(iso);
  day.setHours(0, 0, 0, 0);
  return day;
};

const isRefused = (event: AccountSecurityEventDto) =>
  event.type === "LOGIN_FAILED";

/** The account's events by day, the latest first as the API gives them. */
export function activityDays(events: AccountSecurityEventDto[]): ActivityDay[] {
  const days: ActivityDay[] = [];

  for (const event of events) {
    const day = startOfDay(event.createdAt);
    let current = days.at(-1);

    if (current?.day.getTime() !== day.getTime()) {
      current = { day, rows: [] };
      days.push(current);
    }

    const last = current!.rows.at(-1);
    const previous = last?.kind === "refused" ? last.events : [];

    if (isRefused(event) && previous[0]?.userAgent === event.userAgent) {
      previous.push(event);
    } else {
      current!.rows.push(
        isRefused(event)
          ? { kind: "refused", events: [event] }
          : { kind: "event", event },
      );
    }
  }

  return days;
}
