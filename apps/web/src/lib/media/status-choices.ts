import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
import { MEDIA_STATUS_META } from "#lib/constants/status-labels.js";
import { m } from "#lib/paraglide/messages.js";
import type { SelectOption } from "#lib/types/select-option.js";
import type { MEDIA_BULK_STATUSES } from "@loomkeep/shared/contracts";

type BulkStatus = (typeof MEDIA_BULK_STATUSES)[number];

/** A status as something to do: "Rewatch" rather than "Rewatching". */
export const bulkStatusLabel = (status: BulkStatus): string =>
  status === "REWATCHING" ? m.media_rewatch() : MEDIA_STATUS_META[status].label;

/**
 * What a title's status can be changed to outside its page, the one it has
 * first where it can't be picked by hand. The API passes over the rest
 * (`setSeriesStatus`): nothing is offered that would do nothing.
 */
export function statusChoices(
  entry: Pick<LibraryEntryDto, "status"> & {
    mediaItem: Pick<LibraryEntryDto["mediaItem"], "type">;
  },
): SelectOption[] {
  const pick = (...statuses: BulkStatus[]) =>
    statuses.map((value) => ({ value, label: bulkStatusLabel(value) }));
  const current = {
    value: entry.status,
    label: MEDIA_STATUS_META[entry.status].label,
  };

  if (entry.mediaItem.type === "MOVIE") return pick("COMPLETED", "DROPPED");

  switch (entry.status) {
    case "COMPLETED":
      return pick("COMPLETED", "REWATCHING");
    case "UP_TO_DATE":
      return [current, ...pick("REWATCHING", "DROPPED")];
    case "REWATCHING":
      return [current, ...pick("COMPLETED")];
    default:
      return pick("COMPLETED", "DROPPED");
  }
}
