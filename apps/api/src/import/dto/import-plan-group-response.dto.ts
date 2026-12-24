import { ImportPlanItemResponseDto } from "./import-plan-item-response.dto";

/** A named group the review renders as one (optionally collapsible) section. */
export class ImportPlanGroupResponseDto {
  /** Stable id the client translates (e.g. "READ", "seriesTracked"). */
  id!: string;
  items!: ImportPlanItemResponseDto[];

  /**
   * The source only suggests these: they start unchecked, where the review
   * otherwise checks every matched item.
   */
  unchecked?: boolean;
}
