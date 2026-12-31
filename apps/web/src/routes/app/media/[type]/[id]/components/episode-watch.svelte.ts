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
import type { SvelteSet } from "svelte/reactivity";
import { asksRewatch, isAired, unwatchedBefore } from "./episodes";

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
 * takes it back. Marking shows at once, through `marking`; the page's data is
 * reloaded behind it, and a refusal puts things back. Call it while a component
 * initialises.
 */
export function createEpisodeWatch({
  seasons,
  marking,
  entry,
  reload,
  onMarking,
  onMarked,
  onBatch,
}: {
  seasons: () => MediaDetailSeasonDto[];
  /**
   * Episodes shown as watched until the reloaded data says so: added here, and
   * taken off here only when the server refuses.
   */
  marking: SvelteSet<string>;
  entry: () => LibraryEntryDto | null;
  reload: () => Promise<void>;
  /** An episode is being marked, from its own button. */
  onMarking: (episodeId: string) => void;
  /** It is saved. */
  onMarked: () => void;
  /** A bulk action went through; the page's data isn't reloaded yet. */
  onBatch: () => void;
}) {
  // "Marquer vu" on an episode with unwatched episodes before it asks first —
  // declining once means we stop asking for the rest of this page view
  // (component instance), not persisted beyond that.
  let catchup = $state<{ episodeId: string; skipped: string[] } | null>(null);
  let declinedCatchup = $state(false);
  // Seeing a finished show's episode again: is the whole show being rewatched?
  // `watchId` is the viewing it would start from.
  let rewatchPrompt = $state<{ count: number; watchId: string } | null>(null);

  function createWatchMutation<V, R>(
    mutate: (variables: V) => Promise<R>,
    onSuccess: (result: R, variables: V) => Promise<void>,
    onError?: (error: unknown, variables: V) => void,
  ) {
    return createApiMutation(() => ({
      mutate,
      onSuccess,
      invalidates: invalidate.library(),
      onError,
      // Where the reader is: the page's top may be long gone.
      errorToast: true,
    }));
  }

  const show = (ids: string[]) => ids.forEach((id) => marking.add(id));
  const putBack = (ids: string[]) => ids.forEach((id) => marking.delete(id));

  /** The reloaded data has the last word on what was being marked. */
  async function settle(ids: string[]) {
    await reload();
    putBack(ids);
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
    ({
      episodeId,
      again,
    }: {
      episodeId: string;
      seenBefore: boolean;
      again: boolean;
    }) => watchEpisode(episodeId, again),
    async (watch, { episodeId, seenBefore }) => {
      const ask = asksRewatch(entry(), seenBefore);
      onMarked();
      await settle([episodeId]);
      if (ask) rewatchPrompt = { count: 1, watchId: watch.id };
    },
    (_error, { episodeId }) => putBack([episodeId]),
  );
  const unmarkMut = createWatchMutation(
    (episodeId: string) => unwatchEpisode(episodeId),
    async ({ removed }) => {
      await reload();
      offerUndo(m.media_bulk_unwatched_one(), { restore: removed });
    },
  );
  const catchupMut = createWatchMutation(
    ({ episodeId }: { episodeId: string; skipped: string[] }) =>
      watchThrough(episodeId),
    (_data, { episodeId, skipped }) => settle([...skipped, episodeId]),
    (_error, { episodeId, skipped }) => putBack([...skipped, episodeId]),
  );
  const markSeasonMut = createWatchMutation(
    ({ seasonId }: { seasonId: string; ids: string[] }) =>
      watchSeason(seasonId),
    (_data, { ids }) => settle(ids),
    (_error, { ids }) => putBack(ids),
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
      if (ask && touched > 0)
        rewatchPrompt = { count: touched, watchId: result.created[0].id };
    },
  );
  const rewatchMut = createWatchMutation(
    (rewatchFromWatchId: string) =>
      updateLibraryEntry(entry()!.id, { rewatching: true, rewatchFromWatchId }),
    async () => {
      rewatchPrompt = null;
      await reload();
    },
  );

  function mark(episodeId: string) {
    const episode = seasons()
      .flatMap((s) => s.episodes)
      .find((e) => e.id === episodeId);
    show([episodeId]);
    onMarking(episodeId);
    markMut.mutate({
      episodeId,
      seenBefore: !!episode && episode.watchCount > 0,
      again: !!episode?.seen,
    });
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
      const now = new Date();
      const skipped = unwatchedBefore(
        seasons(),
        seasonNumber,
        episodeNumber,
      ).flatMap((e) => (e.id && isAired(e, now) ? [e.id] : []));

      if (skipped.length > 0 && !declinedCatchup) {
        catchup = { episodeId, skipped };
        return false;
      }

      mark(episodeId);
      return true;
    },
    unmark(episodeId: string) {
      unmarkMut.mutate(episodeId);
    },
    markSeason(seasonId: string) {
      const now = new Date();
      const ids = seasons()
        .filter((s) => s.id === seasonId)
        .flatMap((s) => s.episodes)
        .flatMap((e) => (e.id && !e.seen && isAired(e, now) ? [e.id] : []));
      show(ids);
      tapFeedback();
      markSeasonMut.mutate({ seasonId, ids });
    },
    unmarkSeason(seasonId: string) {
      unmarkSeasonMut.mutate(seasonId);
    },
    batch: batchMut.mutate,

    /** Whether a change under way targets this episode: its buttons wait. */
    busy(episodeId: string): boolean {
      return (
        (unmarkMut.loading && unmarkMut.variables === episodeId) ||
        [markMut, catchupMut].some(
          (mut) => mut.loading && mut.variables?.episodeId === episodeId,
        )
      );
    },
    markingSeason: (seasonId: string | null) =>
      markSeasonMut.loading && markSeasonMut.variables?.seasonId === seasonId,
    get batchBusy() {
      return batchMut.loading;
    },

    /** The question asked before skipping earlier episodes. */
    get catchup() {
      return catchup && { count: catchup.skipped.length };
    },
    get catchupBusy() {
      return catchupMut.loading;
    },
    confirmCatchup() {
      if (!catchup) return;
      const { episodeId, skipped } = catchup;
      catchup = null;
      show([...skipped, episodeId]);
      tapFeedback();
      catchupMut.mutate({ episodeId, skipped });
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
    startRewatch() {
      if (rewatchPrompt) rewatchMut.mutate(rewatchPrompt.watchId);
    },
    dismissRewatch: () => (rewatchPrompt = null),
  };
}
