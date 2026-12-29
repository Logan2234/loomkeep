/** A day of the year's calendar: how many things the user did in the domains asked for. */
export class ActivityDayResponseDto {
  /** ISO date, e.g. "2026-07-15". */
  date!: string;
  count!: number;
}
