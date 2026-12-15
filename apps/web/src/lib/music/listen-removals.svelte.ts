import { m } from "#lib/paraglide/messages.js";
import { deferUndoable } from "#lib/ui/deferred-action.js";
import type { MusicStatus } from "@loomkeep/shared/enums";

export interface ListenedEntry {
  id: string;
  status: MusicStatus;
  finishedAt: string | null;
  /** Newest first, as the API sends them. */
  relistens: { id: string; finishedAt: string }[];
}

export interface PendingListenRemovals {
  entryId: string;
  relistenIds: string[];
  first: boolean;
}

/**
 * The album's listens as the server will leave them once the pending
 * removals went out: the first listen removed, the oldest relisten left
 * takes its place, or the album goes back to listen.
 */
export function listensAfter<TEntry extends ListenedEntry>(
  entry: TEntry,
  pending: PendingListenRemovals | null,
): TEntry & { promotedRelistenId: string | null } {
  if (!pending || pending.entryId !== entry.id) {
    return { ...entry, promotedRelistenId: null };
  }

  const relistens = entry.relistens.filter(
    (relisten) => !pending.relistenIds.includes(relisten.id),
  );

  if (!pending.first) {
    return { ...entry, relistens, promotedRelistenId: null };
  }

  const oldest = relistens.at(-1);

  if (!oldest) {
    return {
      ...entry,
      status: "TO_LISTEN",
      finishedAt: null,
      relistens: [],
      promotedRelistenId: null,
    };
  }

  return {
    ...entry,
    finishedAt: oldest.finishedAt,
    relistens: relistens.slice(0, -1),
    promotedRelistenId: oldest.id,
  };
}

interface ListenRemovalsOptions {
  removeRelisten: (relistenId: string) => Promise<unknown>;
  removeFirstListen: (entryId: string) => Promise<unknown>;
  /** Refetches the album; the listens stay hidden until it lands. */
  refresh: () => Promise<unknown>;
  onError: (err: unknown) => void;
}

/**
 * Removing the first listen promotes whichever relisten is oldest on the
 * server when the call lands, so an album's removals are not independent:
 * they go out as one batch, under one undo toast, relistens first.
 */
export function createListenRemovals(opts: ListenRemovalsOptions) {
  let pending = $state<PendingListenRemovals | null>(null);
  let busy = $state(false);
  let deferred: ReturnType<typeof deferUndoable> | null = null;
  let inflight: Promise<void> = Promise.resolve();

  async function commit(batch: PendingListenRemovals) {
    busy = true;

    try {
      for (const id of batch.relistenIds) await opts.removeRelisten(id);
      if (batch.first) await opts.removeFirstListen(batch.entryId);
    } catch (err) {
      opts.onError(err);
    } finally {
      await opts.refresh().catch(() => {});
      pending = null;
      busy = false;
    }
  }

  async function add(
    entry: ListenedEntry,
    change: Partial<PendingListenRemovals>,
  ) {
    if (pending && pending.entryId !== entry.id) await settle();
    if (busy) return;
    const batch: PendingListenRemovals = {
      entryId: entry.id,
      relistenIds: [
        ...(pending?.relistenIds ?? []),
        ...(change.relistenIds ?? []),
      ],
      first: (pending?.first ?? false) || (change.first ?? false),
    };
    const count = batch.relistenIds.length + (batch.first ? 1 : 0);
    deferred?.cancel();
    deferred = deferUndoable({
      message:
        count > 1
          ? m.music_listens_removed_toast({ count })
          : batch.first
            ? m.music_first_listen_removed_toast()
            : m.music_relisten_removed_toast(),
      hide: () => (pending = batch),
      restore: () => {
        deferred = null;
        pending = null;
      },
      commit: () => {
        deferred = null;
        inflight = commit(batch);
      },
    });
  }

  /** Sends the pending batch now and waits for it, before another change. */
  function settle(): Promise<void> {
    deferred?.flush();
    return inflight;
  }

  return {
    /** True while a batch is being sent: no further removal until it lands. */
    get busy() {
      return busy;
    },
    apply<TEntry extends ListenedEntry>(entry: TEntry) {
      return listensAfter(entry, pending);
    },
    removeRelisten(entry: ListenedEntry, relistenId: string) {
      void add(entry, { relistenIds: [relistenId] });
    },
    /** The first listen as shown: a promoted relisten is removed by its id. */
    removeFirstListen(entry: ListenedEntry) {
      const promoted = listensAfter(entry, pending).promotedRelistenId;
      void add(entry, promoted ? { relistenIds: [promoted] } : { first: true });
    },
    settle,
  };
}
