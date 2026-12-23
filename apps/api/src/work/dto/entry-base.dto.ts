import {
  ENTRY_NOTES_MAX_LENGTH,
  LOAN_PERSON_MAX_LENGTH,
  OWNERSHIP_SOURCE_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { IsRating } from "../../common/rating-step.validator";

/** What every domain's library entry takes, created or patched. */
export class EntryBaseDto {
  @IsOptional()
  @IsRating()
  rating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(ENTRY_NOTES_MAX_LENGTH)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;
}

/** What patching an entry takes in every domain, besides its own statuses. */
export class UpdateEntryBaseDto extends EntryBaseDto {
  @IsOptional()
  @IsDateString()
  startedAt?: string | null;

  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;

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
