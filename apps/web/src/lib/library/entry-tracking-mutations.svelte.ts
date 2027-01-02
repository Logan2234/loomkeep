import { invalidate } from "#lib/api/invalidations.js";
import type { QueryKey } from "@tanstack/svelte-query";
import { SvelteSet } from "svelte/reactivity";
import { createApiMutation } from "../api/mutation.svelte";
import { m } from "../paraglide/messages.js";
import { deferUndoable } from "../ui/deferred-action.js";

interface EntryTrackingMutationsOptions<TDetail, TChanges> {
  /** The detail query's own key, refetched after every mutation below. */
  detailKey: () => QueryKey;
  /** The currently loaded detail, read fresh at mutate time. */
  detail: () => TDetail | null | undefined;
  /** The tracked entry's id, once one exists. */
  entryId: () => string | undefined;
  upsert: (detail: TDetail) => Promise<unknown>;
  /** Patches the tracked entry (status, notes, ownership, favorite…). */
  update: (entryId: string, changes: TChanges) => Promise<unknown>;
  remove: (entryId: string) => Promise<unknown>;
  /**
   * Records a rewatch/reread/relisten, just now or at a past date. Omit for
   * domains with no replay concept.
   */
  addReplay?: (entryId: string, finishedAt?: string | null) => Promise<unknown>;
  removeReplay?: (replayId: string) => Promise<unknown>;
}

/**
 * The add/patch/remove(/replay) mutation set every media-detail page (books,
 * games, music, media) wires up identically against its own domain's entry
 * endpoints — only the endpoint functions and the upsert payload's shape
 * differ. Factored out so a shared bugfix (e.g. the invalidation list) only
 * needs to land once.
 */
export function createEntryTrackingMutations<TDetail, TChanges>(
  opts: EntryTrackingMutationsOptions<TDetail, TChanges>,
) {
  // Shown as untracked until the undo toast leaves, then removed for real.
  // By id: the page component outlives a navigation to another work.
  const removedIds = new SvelteSet<string>();
  // Keyed by work: the toast of one can outlive a visit to another, whose own
  // entry may be removed meanwhile.
  const cancelPending = new Map<string, () => void>();
  const sentRemovals = new Map<string, Promise<unknown>>();
  const currentWork = () => JSON.stringify(opts.detailKey());

  /**
   * Claims this work's entry back from its removal: cancelled while still
   * undoable, waited for once sent. False when the entry is gone.
   */
  function keep(): Promise<boolean> {
    const work = currentWork();

    cancelPending.get(work)?.();

    const sent = sentRemovals.get(work);
    if (!sent) return Promise.resolve(true);
    return sent.then(
      () => false,
      () => true,
    );
  }

  const addMut = createApiMutation(() => ({
    mutate: async () => {
      await keep();
      return opts.upsert(opts.detail()!);
    },
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  const patchMut = createApiMutation(() => ({
    mutate: (changes: TChanges) => opts.update(opts.entryId()!, changes),
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  const removeMut = createApiMutation(() => ({
    mutate: ({ entryId, work }: { entryId: string; work: string }) => {
      const done = opts.remove(entryId);
      sentRemovals.set(work, done);

      const clear = () => {
        if (sentRemovals.get(work) === done) sentRemovals.delete(work);
      };

      done.then(clear, clear);
      return done;
    },
    onError: (_err: unknown, { entryId }) => removedIds.delete(entryId),
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  function remove() {
    const entryId = opts.entryId();
    if (!entryId) return;
    const work = currentWork();

    const restore = () => {
      cancelPending.delete(work);
      removedIds.delete(entryId);
    };

    const undoable = deferUndoable({
      message: m.tracking_removed_toast(),
      scope: "library",
      hide: () => removedIds.add(entryId),
      restore,
      commit: () => {
        cancelPending.delete(work);
        return removeMut.mutateAsync({ entryId, work });
      },
    });
    cancelPending.set(work, () => {
      undoable.cancel();
      restore();
    });
  }

  const addReplayMut = createApiMutation(() => ({
    mutate: (finishedAt?: string | null) =>
      opts.addReplay!(opts.entryId()!, finishedAt),
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  const removedReplayIds = new SvelteSet<string>();
  const removeReplayMut = createApiMutation(() => ({
    mutate: (replayId: string) => opts.removeReplay!(replayId),
    onError: (_err: unknown, replayId: string) =>
      removedReplayIds.delete(replayId),
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  // Its date can't be typed back in: undoable, unlike recording one.
  function removeReplay(replayId: string) {
    deferUndoable({
      message: m.media_rewatch_removed_toast(),
      hide: () => removedReplayIds.add(replayId),
      restore: () => removedReplayIds.delete(replayId),
      commit: () => removeReplayMut.mutate(replayId),
    });
  }

  return {
    addMut,
    patchMut,
    remove,
    keep,
    /** The detail's entry, or none while its removal can still be undone. */
    shown<TEntry extends { id: string }>(
      entry: TEntry | null | undefined,
    ): TEntry | null {
      return entry && !removedIds.has(entry.id) ? entry : null;
    },
    addReplayMut,
    removeReplayMut,
    removeReplay,
    shownReplays<TReplay extends { id: string }>(replays: TReplay[]) {
      return replays.filter((replay) => !removedReplayIds.has(replay.id));
    },
  };
}
