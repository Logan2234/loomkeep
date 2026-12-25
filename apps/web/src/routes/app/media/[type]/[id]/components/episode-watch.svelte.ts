import {
  batchEpisodeWatches,
  undoEpisodeWatches,
  unwatchEpisode,
  unwatchSeason,
  updateLibraryEntry,
  watchEpisode,
  watchSeason,
  watchThrough,
} from "#lib/api/client.js";
import { resolveApiError } from "#lib/api/errors.js";
import type {
  EpisodeWatchRestoreBodyDto,
  LibraryEntryDto,
  MediaDetailSeasonDto,
} from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { tapFeedback } from "#lib/native/haptics.js";
import { m } from "#lib/paraglide/messages.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import type { EpisodeWatchBatchAction } from "@loomkeep/shared/contracts";
import { asksRewatch, unwatchedGapCount } from "./episodes";

const UNDO_MS = 5000;

/** What takes a watch, or its removal, back. */
interface UndoBody {
  deleteWatchIds?: string[];
  restore?: EpisodeWatchRestoreBodyDto[];
}

function bulkMessage(action: EpisodeWatchBatchAction, count: number): string {
  if (action === "watch") {
    return count === 1
      ? m.media_bulk_watched_one()
      : m.media_bulk_watched({ count });
  }

  if (action === "rewatch") {
    return count === 1
      ? m.media_bulk_rewatched_one()
      : m.media_bulk_rewatched({ count });
  }

  return count === 1
    ? m.media_bulk_unwatched_one()
    : m.media_bulk_unwatched({ count });
}

/**
 * Marks a show's episodes watched, one, several or a season at a time, and
 * takes it back. Every change reloads the page's data before anything else is
 * said of it. Call it while a component initialises.
 */
export function createEpisodeWatch({
  seasons,
  entry,
  reload,
  onError,
  onMarked,
  onBatch,
}: {
  seasons: () => MediaDetailSeasonDto[];
  entry: () => LibraryEntryDto | null;
  reload: () => Promise<void>;
  onError: (message: string) => void;
  /** An episode was just marked, from its own button. */
  onMarked: (episodeId: string) => void;
  /** A bulk action went through; the page's data isn't reloaded yet. */
  onBatch: () => void;
}) {
  // "Marquer vu" on an episode with unwatched episodes before it asks first —
  // declining once means we stop asking for the rest of this page view
  // (component instance), not persisted beyond that.
  let catchup = $state<{ episodeId: string; count: number } | null>(null);
  let declinedCatchup = $state(false);
  // Seeing a finished show's episode again: is the whole show being rewatched?
  let rewatchPrompt = $state<{ count: number } | null>(null);

  function createWatchMutation<V, R>(
    mutate: (variables: V) => Promise<R>,
    onSuccess: (result: R, variables: V) => Promise<void>,
  ) {
    return createApiMutation(() => ({
      mutate,
      onSuccess,
      invalidates: invalidate.library(),
      onError: (err) => onError(resolveApiError(err)),
    }));
  }

  const undoMut = createWatchMutation(
    (body: UndoBody) => undoEpisodeWatches(body),
    async () => {
      await reload();
      toast.success(m.media_action_undone(), 2000);
    },
  );

  function offerUndo(message: string, body: UndoBody) {
    toast.action(
      message,
      { label: m.common_cancel(), onSelect: () => undoMut.mutate(body) },
      "info",
      UNDO_MS,
    );
  }

  const markMut = createWatchMutation(
    (episodeId: string) => watchEpisode(episodeId),
    async (_data, episodeId) => {
      const seenBefore = seasons().some((s) =>
        s.episodes.some((e) => e.id === episodeId && e.watchCount > 0),
      );
      const ask = asksRewatch(entry(), seenBefore);
      await reload();
      onMarked(episodeId);
      if (ask) rewatchPrompt = { count: 1 };
    },
  );
  const unmarkMut = createWatchMutation(
    (episodeId: string) => unwatchEpisode(episodeId),
    async ({ removed }) => {
      await reload();
      offerUndo(m.media_bulk_unwatched_one(), { restore: removed });
    },
  );
  const catchupMut = createWatchMutation(
    (episodeId: string) => watchThrough(episodeId),
    async () => {
      await reload();
      tapFeedback();
    },
  );
  const markSeasonMut = createWatchMutation(
    (seasonId: string) => watchSeason(seasonId),
    async () => {
      await reload();
      tapFeedback();
    },
  );
  const unmarkSeasonMut = createWatchMutation(
    (seasonId: string) => unwatchSeason(seasonId),
    async ({ removed }) => {
      await reload();
      const count = new Set(removed.map((watch) => watch.episodeId)).size;
      offerUndo(bulkMessage("unwatch", count), { restore: removed });
    },
  );
  const batchMut = createWatchMutation(
    ({
      action,
      ids,
    }: {
      action: EpisodeWatchBatchAction;
      ids: string[];
      /** Every viewing of one episode, from its "Watched" menu. */
      single?: { code: string; count: number };
    }) => batchEpisodeWatches(action, ids),
    async (result, { action, single }) => {
      const ask = action === "rewatch" && asksRewatch(entry(), true);
      onBatch();
      await reload();
      tapFeedback();
      const touched =
        action === "unwatch"
          ? new Set(result.removed.map((r) => r.episodeId)).size
          : result.created.length;
      offerUndo(
        single ? m.media_watches_undone(single) : bulkMessage(action, touched),
        action === "unwatch"
          ? { restore: result.removed }
          : { deleteWatchIds: result.created.map((w) => w.id) },
      );
      if (ask && touched > 0) rewatchPrompt = { count: touched };
    },
  );
  const rewatchMut = createWatchMutation<void, unknown>(
    () => updateLibraryEntry(entry()!.id, { rewatching: true }),
    async () => {
      rewatchPrompt = null;
      await reload();
    },
  );

  function mark(episodeId: string) {
    onError("");
    markMut.mutate(episodeId);
  }

  return {
    mark,
    /**
     * Entry point for every "Marquer vu" — asks first if it would silently
     * skip over earlier unwatched episodes. Whether it went straight through.
     */
    requestMark(
      seasonNumber: number,
      episodeNumber: number,
      episodeId: string,
    ): boolean {
      const gap = unwatchedGapCount(seasons(), seasonNumber, episodeNumber);

      if (gap > 0 && !declinedCatchup) {
        catchup = { episodeId, count: gap };
        return false;
      }

      mark(episodeId);
      return true;
    },
    unmark(episodeId: string) {
      onError("");
      unmarkMut.mutate(episodeId);
    },
    markSeason(seasonId: string) {
      onError("");
      markSeasonMut.mutate(seasonId);
    },
    unmarkSeason(seasonId: string) {
      onError("");
      unmarkSeasonMut.mutate(seasonId);
    },
    batch: batchMut.mutate,

    /** Whether a change under way targets this episode: its buttons wait. */
    busy(episodeId: string): boolean {
      return [markMut, unmarkMut, catchupMut].some(
        (mut) => mut.loading && mut.variables === episodeId,
      );
    },
    markingSeason: (seasonId: string | null) =>
      markSeasonMut.loading && markSeasonMut.variables === seasonId,
    get batchBusy() {
      return batchMut.loading;
    },

    /** The question asked before skipping earlier episodes. */
    get catchup() {
      return catchup;
    },
    get catchupBusy() {
      return catchupMut.loading;
    },
    confirmCatchup() {
      if (!catchup) return;
      const { episodeId } = catchup;
      catchup = null;
      onError("");
      catchupMut.mutate(episodeId);
    },
    declineCatchup() {
      if (!catchup) return;
      const { episodeId } = catchup;
      declinedCatchup = true;
      catchup = null;
      mark(episodeId);
    },

    /** The question asked once a finished show's episode is seen again. */
    get rewatchPrompt() {
      return rewatchPrompt;
    },
    get rewatchBusy() {
      return rewatchMut.loading;
    },
    startRewatch: () => rewatchMut.mutate(),
    dismissRewatch: () => (rewatchPrompt = null),
  };
}
