export class AdminSurveyCountResponseDto {
  /** The answer's code (a `Survey*` or `AcquisitionSource` value, or a language). */
  value!: string;
  count!: number;
}

export class AdminSurveyMissingResponseDto {
  /** `YYYY-MM-DD`. */
  day!: string;

  /** What the administrator said was missing, as written. */
  text!: string;
  version!: string;
}

export class AdminSurveyContactResponseDto {
  /** `YYYY-MM-DD`. */
  day!: string;
  email!: string;
}

/** What self-hosted instances answered; null everywhere but the hosted instance. */
export class AdminSelfHostSurveyResponseDto {
  total!: number;

  /** Each list is descending by count. */
  audience!: AdminSurveyCountResponseDto[];
  hosting!: AdminSurveyCountResponseDto[];
  source!: AdminSurveyCountResponseDto[];
  reasons!: AdminSurveyCountResponseDto[];
  media!: AdminSurveyCountResponseDto[];
  previousTools!: AdminSurveyCountResponseDto[];
  locales!: AdminSurveyCountResponseDto[];

  /** Newest first, at most 30. */
  missing!: AdminSurveyMissingResponseDto[];

  /** Newest first, at most 50; the administrators who left an address. */
  contacts!: AdminSurveyContactResponseDto[];
}
