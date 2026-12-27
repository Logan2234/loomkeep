import type { Domain, MediaType } from "@loomkeep/shared/enums";
import { ImportPlanGroupResponseDto } from "./import-plan-group-response.dto";

export class ImportPlanListResponseDto {
  name!: string;

  /** Titles the export puts in it; unmatched or excluded ones are dropped at commit. */
  itemCount!: number;
}

export class ImportPlanCountsResponseDto {
  total!: number;
  matched!: number;
  unresolved!: number;

  /** Titles the catalogue didn't answer for: they may exist, analyzing again tells. */
  apiErrors!: number;
}

/** The analysis result: everything the user reviews before writing. */
export class ImportPlanResponseDto {
  groups!: ImportPlanGroupResponseDto[];
  counts!: ImportPlanCountsResponseDto;

  /** Which catalogue the manual-match search hits. */
  searchDomain!: Domain;

  /** Optional media-type restriction for a source tied to one catalogue. */
  searchMediaType?: MediaType;

  /**
   * Custom lists the commit will create, absent when the source exports none.
   * A list whose title the user already has is left out: the commit skips it.
   */
  lists?: ImportPlanListResponseDto[];

  /**
   * Lines left out because their domain is off for this user (a CSV mixing
   * domains): they aren't items, so the review would not show them otherwise.
   */
  skippedLines?: number;

  /**
   * Set when the source read only this many of the most recent entries
   * (ListenBrainz's API): the rest of the history needs the source's export.
   */
  historyLimit?: number;
}
