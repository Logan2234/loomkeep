import type { Domain, MediaType } from "@loomkeep/shared/enums";
import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import type { ImportItemContext } from "./import-item-context-response.dto";
import { IMPORT_ITEM_CONTEXT_MODELS } from "./import-item-context-response.dto";
import { ImportMatchResponseDto } from "./import-match-response.dto";

@ApiExtraModels(...IMPORT_ITEM_CONTEXT_MODELS)
export class ImportPlanItemResponseDto {
  /** Stable id carrying the user's decision from analyze → commit. */
  key!: string;

  /** Catalogue title once matched; falls back to the source title. */
  title!: string;

  /** Raw title from the export, shown when the match looks uncertain. */
  sourceTitle!: string;
  @ApiProperty({
    oneOf: IMPORT_ITEM_CONTEXT_MODELS.map((model) => ({
      $ref: getSchemaPath(model),
    })),
  })

  /** What the client formats as the item's preview line, in its own locale. */
  context!: ImportItemContext;

  coverUrl!: string | null;

  /** Auto-resolved match, or null when it needs a manual search. */
  match!: ImportMatchResponseDto | null;

  /** Default inclusion — true when confidently resolved and not already tracked. */
  include!: boolean;

  /** Already in the user's library (the UI flags/skips it). */
  alreadyInLibrary!: boolean;

  /**
   * Status pre-selected for the per-item control (the domain's own enum value,
   * e.g. "READ", "BACKLOG"). null when the source has no per-item status choice
   * (TV Time derives status from watch progress at commit).
   */
  defaultStatus!: string | null;

  /**
   * Which catalogue this item's manual search hits, when it isn't the plan's
   * (a CSV mixing films, books, games and albums).
   */
  searchDomain?: Domain;

  /** The media type this item's manual search keeps to, if any. */
  searchMediaType?: MediaType;

  /** Resolution failed on an API error (rate limit/outage), not a real miss. */
  apiError?: boolean;
}
