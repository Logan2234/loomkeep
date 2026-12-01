import type { ListViewerRole } from "@loomkeep/shared/contracts";
import { ListItemResponseDto } from "./list-item-response.dto";
import { ListResponseDto } from "./list-response.dto";

/** A list plus its items, ordered by `position` — the single-list view. */
export class ListDetailResponseDto extends ListResponseDto {
  items!: ListItemResponseDto[];
  viewerRole!: ListViewerRole;

  /** Has at least one editor. Always false for a VIEWER, who can't know. */
  collaborative!: boolean;

  /** The viewer turned this list's notifications off. False for a VIEWER. */
  notificationsMuted!: boolean;
}
