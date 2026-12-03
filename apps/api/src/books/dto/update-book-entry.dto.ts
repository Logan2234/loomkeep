import {
  ENTRY_NOTES_MAX_LENGTH,
  LOAN_PERSON_MAX_LENGTH,
  MAX_PAGE_NUMBER,
  MAX_REFERENCE_PAGE_COUNT,
  OWNERSHIP_SOURCE_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import { BookOwnershipStatus, BookStatus } from "@loomkeep/shared/enums";
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { IsRatingStep } from "../../common/rating-step.validator";

/** Body for patching an existing book library entry. */
export class UpdateBookEntryDto {
  @IsOptional()
  @IsIn(Object.values(BookStatus))
  status?: BookStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  @IsRatingStep()
  rating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(ENTRY_NOTES_MAX_LENGTH)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;

  /** Current reading position, in pages; no further than the edition's page count. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PAGE_NUMBER)
  currentPage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  editionKey?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_REFERENCE_PAGE_COUNT)
  referencePageCount?: number | null;

  @IsOptional()
  @IsDateString()
  startedAt?: string | null;

  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;

  @IsOptional()
  @IsIn(Object.values(BookOwnershipStatus))
  ownershipStatus?: BookOwnershipStatus;

  @IsOptional()
  @IsString()
  @MaxLength(OWNERSHIP_SOURCE_MAX_LENGTH)
  ownershipSource?: string | null;

  /** See the entry's `lentOut`; only kept while the copy is PHYSICAL. */
  @IsOptional()
  @IsBoolean()
  lentOut?: boolean;

  /** true: the running loan comes back; false: undoes that (the undo toast). */
  @IsOptional()
  @IsBoolean()
  loanReturned?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(LOAN_PERSON_MAX_LENGTH)
  loanPerson?: string | null;

  /** YYYY-MM-DD, not in the future. */
  @IsOptional()
  @IsDateString({ strict: true })
  loanSince?: string | null;
}
