import type {
  ModerationLegalBasis,
  ModerationMeasure,
  ReportCategory,
} from "@loomkeep/shared/enums";

export class TransparencyCategoryCountResponseDto {
  category!: ReportCategory;
  count!: number;
}

export class TransparencyMeasureCountResponseDto {
  measure!: ModerationMeasure;
  count!: number;
}

export class TransparencyLegalBasisCountResponseDto {
  legalBasis!: ModerationLegalBasis;
  count!: number;
}

export class TransparencyReportsResponseDto {
  total!: number;
  withMeasure!: number;
  closedWithoutMeasure!: number;
  pending!: number;
  byCategory!: TransparencyCategoryCountResponseDto[];
  medianHandlingHours!: number | null;
}

export class TransparencyMeasuresResponseDto {
  total!: number;
  withoutReport!: number;
  byMeasure!: TransparencyMeasureCountResponseDto[];
  byLegalBasis!: TransparencyLegalBasisCountResponseDto[];
}

/** `GET /transparency` response: one calendar year of moderation, aggregated for the public page. */
export class ModerationTransparencyResponseDto {
  year!: number;

  /** Every year since the first report or measure, newest first. */
  years!: number[];
  reports!: TransparencyReportsResponseDto;
  measures!: TransparencyMeasuresResponseDto;
}
