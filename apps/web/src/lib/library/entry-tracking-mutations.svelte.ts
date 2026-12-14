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
  /** Records a rewatch/reread/relisten. Omit for domains with no replay concept. */
  addReplay?: (entryId: string) => Promise<unknown>;
  removeReplay?: (replayId: string) => Promise<unknown>;
  /** The undo toast once a replay is removed; a film's rewatch by default. */
  replayRemovedMessage?: () => string;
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
  let removedId = $state<string | null>(null);
  let pendingRemoval: { cancel: () => void } | null = null;

  const addMut = createApiMutation(() => ({
    mutate: () => {
      // Tracked again before the removal went out: it never goes out.
      pendingRemoval?.cancel();
      removedId = null;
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
    mutate: (entryId: string) => opts.remove(entryId),
    onError: () => (removedId = null),
    invalidates: invalidate.libraryEntry(opts.detailKey()),
    errorToast: true,
  }));

  function remove() {
    const entryId = opts.entryId();
    if (!entryId) return;
    pendingRemoval = deferUndoable({
      message: m.tracking_removed_toast(),
      hide: () => (removedId = entryId),
      restore: () => (removedId = null),
      commit: () => {
        pendingRemoval = null;
        removeMut.mutate(entryId);
      },
    });
  }

  const addReplayMut = createApiMutation(() => ({
    mutate: () => opts.addReplay!(opts.entryId()!),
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
      message: (opts.replayRemovedMessage ?? m.media_rewatch_removed_toast)(),
      hide: () => removedReplayIds.add(replayId),
      restore: () => removedReplayIds.delete(replayId),
      commit: () => removeReplayMut.mutate(replayId),
    });
  }

  return {
    addMut,
    patchMut,
    remove,
    /** The detail's entry, or none while its removal can still be undone. */
    shown<TEntry extends { id: string }>(
      entry: TEntry | null | undefined,
    ): TEntry | null {
      return entry && entry.id !== removedId ? entry : null;
    },
    addReplayMut,
    removeReplayMut,
    removeReplay,
    shownReplays<TReplay extends { id: string }>(replays: TReplay[]) {
      return replays.filter((replay) => !removedReplayIds.has(replay.id));
    },
  };
}
