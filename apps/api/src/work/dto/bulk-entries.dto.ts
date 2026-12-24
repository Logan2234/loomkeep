import { OWNERSHIP_SOURCE_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { SavedViewFiltersBody } from "./saved-view-filters.dto";

/** Explicit picks a bulk action accepts at most; past that, target the filters instead. */
const BULK_ENTRIES_MAX_IDS = 500;

/**
 * Which entries a bulk action targets: exactly one of the explicit `ids`, or
 * every entry the library list shows under `filters` (loaded or not).
 */
export class BulkEntriesTargetBody {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BULK_ENTRIES_MAX_IDS)
  @IsString({ each: true })
  ids?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => SavedViewFiltersBody)
  filters?: SavedViewFiltersBody;

  /** With `filters`: the `next` of the previous call, to go on from there. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  after?: string;
}

/** What every domain's bulk update accepts besides its own `status` and `ownershipStatus`. */
export class BulkUpdateEntriesBaseBody extends BulkEntriesTargetBody {
  @IsOptional()
  @IsBoolean()
  favorite?: boolean;

  /** Adds the entries' works to this list. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  listId?: string;

  /** The detail that goes with `ownershipStatus` ("Netflix"); cleared when omitted. */
  @IsOptional()
  @IsString()
  @MaxLength(OWNERSHIP_SOURCE_MAX_LENGTH)
  ownershipSource?: string | null;
}

export class BulkEntriesResultResponseDto {
  updated!: number;

  /** Already in that state, already in the list, or not applicable (e.g. a movie with nothing to mark). */
  skipped!: number;

  /**
   * With `filters`: more entries match, send it back as `after` to process
   * the next batch. Null once every one was.
   */
  next!: string | null;
}
