import type { ReleaseDatePrecision } from "@loomkeep/shared/enums";
import { isReleaseUpcoming } from "@loomkeep/shared/rules";
import { utcDateKey } from "../common/date.util";

/** Whether a stored game or album isn't out yet: albums follow the games' rule (MUS-34). */
export function isItemUpcoming(item: {
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
}): boolean {
  return isReleaseUpcoming(
    item.releaseDate ? utcDateKey(item.releaseDate) : null,
    item.releaseDatePrecision,
  );
}
