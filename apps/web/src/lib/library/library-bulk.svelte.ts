import { resolveApiError } from "#lib/api/errors.js";
import type {
  BulkEntriesResultDto,
  BulkEntriesTargetBody,
  SavedViewFiltersDto,
} from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { deferUndoable } from "#lib/ui/deferred-action.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { useQueryClient } from "@tanstack/svelte-query";
import { onDestroy } from "svelte";
import { runInBatches } from "./bulk-batches";
import type { LibrarySelectionState } from "./library-selection.svelte";
import type { BulkUpdateEntries, LibraryBulkActions } from "./library-view";

function resultMessage(
  result: Pick<BulkEntriesResultDto, "updated" | "skipped"> & {
    stopped?: boolean;
  },
): string {
  const done =
    result.updated === 1
      ? m.library_bulk_done_one({ count: result.updated })
      : m.library_bulk_done_many({ count: result.updated });
  const parts = [done];
  if (result.skipped > 0)
    parts.push(
      result.skipped === 1
        ? m.library_bulk_skipped_one()
        : m.library_bulk_skipped({ count: result.skipped }),
    );
  if (result.stopped) parts.push(m.library_bulk_stopped());
  return parts.join(" · ");
}

/**
 * A library's bulk actions on its selection. A target given by the filters
 * runs a batch per call (the API caps it): its progress shows, and it can be
 * stopped between two batches. Leaving the page stops it too. Call it while a
 * component initialises.
 */
export function createLibraryBulk<T>({
  actions,
  selection,
  filters,
}: {
  actions: () => LibraryBulkActions | undefined;
  selection: LibrarySelectionState<T>;
  /** What the list is filtered by, statuses shown unpicked included. */
  filters: () => SavedViewFiltersDto;
}) {
  const queryClient = useQueryClient();
  let run = $state<{ done: number; total: number } | null>(null);
  let stopping = $state(false);
  const stop = { requested: false };
  onDestroy(() => (stop.requested = true));

  async function inBatches<D extends BulkEntriesTargetBody>(
    dto: D,
    call: (dto: D) => Promise<BulkEntriesResultDto>,
  ) {
    const total = selection.count;
    stop.requested = false;
    stopping = false;
    if (dto.filters) run = { done: 0, total };

    try {
      return await runInBatches(dto, call, {
        stop,
        onProgress: (done) => {
          if (run) run = { done, total };
        },
      });
    } finally {
      run = null;
    }
  }

  const updateMut = createApiMutation(() => ({
    mutate: (dto: BulkUpdateEntries) => inBatches(dto, actions()!.update),
    invalidates: invalidate.library(),
    successToast: resultMessage,
    errorToast: true,
  }));

  return {
    get run() {
      return run;
    },
    get stopping() {
      return stopping;
    },
    get busy() {
      return updateMut.loading;
    },
    stop() {
      stop.requested = true;
      stopping = true;
    },
    update(action: Omit<BulkUpdateEntries, "ids" | "filters">) {
      updateMut.mutate({ ...selection.target(filters()), ...action });
    },
    remove() {
      const target = selection.target(filters());
      const { count } = selection;
      deferUndoable({
        message:
          count === 1
            ? m.library_bulk_removed_one({ count })
            : m.library_bulk_removed_many({ count }),
        scope: "library",
        hide: () => {
          selection.hidePicked();
          selection.exit();
        },
        restore: () => selection.unhide(),
        // Kept by hand rather than through `createApiMutation`: the entries
        // stay hidden until the refetch lands, or they would flash back in.
        commit: async () => {
          try {
            await inBatches(target, actions()!.remove);
            await Promise.all(
              invalidate
                .library()
                .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
            );
          } catch (err) {
            toast.error(resolveApiError(err));
          } finally {
            selection.unhide();
          }
        },
      });
    },
  };
}
