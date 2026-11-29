export class HeatmapDayResponseDto {
  /** ISO date, e.g. "2026-07-15". */
  date!: string;
  count!: number;
}

export class WeekdayCountResponseDto {
  /** 0=Sunday..6=Saturday (UTC). */
  weekday!: number;
  count!: number;
}

export class HourCountResponseDto {
  /** 0..23 (UTC). */
  hour!: number;
  count!: number;
}

export class MonthMinutesResponseDto {
  /** e.g. "2026-07". */
  month!: string;
  minutes!: number;
}

export class YearMinutesResponseDto {
  year!: number;
  minutes!: number;
}

/**
 * Vidéo's "activité dans le temps" section — the only domain with a true
 * per-event log (EpisodeWatch), so temporal stats start here. The heatmap
 * and monthly/yearly bars always span their own natural full range; only
 * `byWeekday`/`byHour` respect the requested `StatsWindow`.
 */
export class VideoTemporalResponseDto {
  /** Daily watch counts, last 365 days, zero-filled. */
  heatmap!: HeatmapDayResponseDto[];

  /** 7 zero-filled buckets, within the requested window. */
  byWeekday!: WeekdayCountResponseDto[];

  /** 24 zero-filled buckets, within the requested window. */
  byHour!: HourCountResponseDto[];

  /** Last 12 calendar months, zero-filled, chronological. */
  monthlyMinutes!: MonthMinutesResponseDto[];

  /** Every year with activity, ascending. */
  yearlyMinutes!: YearMinutesResponseDto[];

  /** The year from `yearlyMinutes` with the most minutes; null if no data. */
  mostActiveYear!: number | null;
}
