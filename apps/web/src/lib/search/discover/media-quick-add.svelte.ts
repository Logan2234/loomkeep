import { upsertLibraryEntry } from "#lib/api/client.js";
import type { MediaSummaryDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { fetchTrackedMedia, trackKey } from "#lib/work/tracked-media.js";

/** Whether a catalogue title is already tracked, and adding it as planned. */
export function createMediaQuickAdd() {
  const trackedQuery = createApiQuery(() => ({
    key: keys.library.tracked(),
    fetch: fetchTrackedMedia,
  }));
  const addMut = createApiMutation(() => ({
    mutate: (media: MediaSummaryDto) =>
      upsertLibraryEntry({
        source: media.source,
        sourceId: media.sourceId,
        type: media.type,
        status: "PLANNED",
      }),
    invalidates: invalidate.tracked("media"),
    errorToast: true,
  }));

  return {
    // A failed library load only costs the "tracked" mark.
    isTracked: (media: MediaSummaryDto) =>
      !!trackedQuery.data?.has(trackKey(media.type, media.sourceId)),
    add: (media: MediaSummaryDto) => addMut.mutate(media),
  };
}
