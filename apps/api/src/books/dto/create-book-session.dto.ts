import {
  MAX_PAGE_NUMBER,
  MAX_SESSION_DURATION_MINUTES,
  SESSION_NOTES_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import { SessionCycleAction } from "@loomkeep/shared/enums";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class CreateBookSessionDto {
  /** 0 when the reader doesn't track their reading time. */
  @IsInt()
  @Min(0)
  @Max(MAX_SESSION_DURATION_MINUTES)
  durationMinutes!: number;

  @IsDateString()
  occurredAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(SESSION_NOTES_MAX_LENGTH)
  notes?: string | null;

  @IsOptional()
  @IsIn(Object.values(SessionCycleAction))
  cycleAction?: SessionCycleAction;

  /** Quantity mode. Mutually exclusive with startPage/endPage. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_NUMBER)
  pagesRead?: number;

  /** Range mode. Both values are required together. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PAGE_NUMBER)
  startPage?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_NUMBER)
  endPage?: number;
}
