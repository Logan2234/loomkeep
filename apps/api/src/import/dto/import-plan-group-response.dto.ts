import { ImportPlanItemResponseDto } from "./import-plan-item-response.dto";

/** A named group the review renders as one (optionally collapsible) section. */
export class ImportPlanGroupResponseDto {
  /** Stable id the client translates (e.g. "READ", "seriesTracked"). */
  id!: string;
  items!: ImportPlanItemResponseDto[];
}
