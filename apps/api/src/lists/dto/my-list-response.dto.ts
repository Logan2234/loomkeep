import type { ListViewerRole } from "@loomkeep/shared/contracts";
import { ListResponseDto } from "./list-response.dto";

/** A list plus a lightweight preview, for "Mes listes" and profile carousels. */
export class MyListResponseDto extends ListResponseDto {
  itemCount!: number;

  /**
   * Covers of up to the first 4 items, oldest-position first, for the
   * collage preview (1 image = full cover, 2-4 = a quadrant grid). Empty
   * when the list has no items yet.
   */
  previewImageUrls!: string[];

  /**
   * OWNER or EDITOR relative to the list this array is scoped to (the caller
   * for "my lists"/"editable lists", or the profile being viewed for a
   * user's lists) — never VIEWER, a list wouldn't appear in these arrays
   * otherwise. Drives the "you're invited on this one" indicator.
   */
  role!: Extract<ListViewerRole, "OWNER" | "EDITOR">;
}
