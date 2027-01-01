import type {
  EpisodeListensDto,
  PodcastEntryDto,
  UndoEpisodeListensDto,
} from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import {
  batchEpisodeListens,
  listenThrough,
  undoEpisodeListens,
  updatePodcastEntry,
} from "#lib/api/podcasts.js";
import { useMyLevel } from "#lib/gamification/my-level.svelte.js";
import { useXpGain } from "#lib/gamification/xp-gain.svelte.js";
import { tapFeedback } from "#lib/native/haptics.js";
import { m } from "#lib/paraglide/messages.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import type { EpisodeListenBatchAction } from "@loomkeep/shared/contracts";
import type { QueryKey } from "@tanstack/svelte-query";
import { SvelteSet } from "svelte/reactivity";

/** Long enough for the tick and the bar to play their reward out. */
const REWARD_MS = 600;

/**
 * Marking a show's episodes, from the next one or from the list: the undo of
 * what one tap can't take back, and what was just marked, for its tick and its bar to answer.
 */
export function createEpisodeListening(options: {
  entry: () => PodcastEntryDto | null;
  /** The show's page. */
  detailKey: () => QueryKey;
}) {
  const touched = $derived(invalidate.libraryEntry(options.detailKey()));
  let justHeard = $state<string | null>(null);
  let offered: number | null = null;
  let lastHeard = $state<string | null>(null);
  // Shown as ticked at once; the server's answer takes over on the refetch.
  const heardNow = new SvelteSet<string>();
  const level = useMyLevel();
  const gain = useXpGain(() => level.xp);

  const undoMut = createApiMutation(() => ({
    mutate: async ({
      startedEntry,
      ...body
    }: UndoEpisodeListensDto & { startedEntry?: string }) => {
      await undoEpisodeListens(body);

      if (startedEntry) {
        await updatePodcastEntry(startedEntry, {
          status: "TO_LISTEN",
          startedAt: null,
        });
      }
    },
    invalidates: touched,
    errorToast: true,
  }));

  function offerUndo(result: EpisodeListensDto) {
    const { createdIds, removed, started } = result;
    // Several listens of one episode are taken away together.
    const count =
      createdIds.length || new Set(removed.map((l) => l.episodeId)).size;
    if (count === 0) return;

    const marked = createdIds.length > 0;
    const message =
      count === 1
        ? marked
          ? m.podcast_listens_marked_one()
          : m.podcast_listens_removed_one()
        : marked
          ? m.podcast_listens_marked_many({ count })
          : m.podcast_listens_removed_many({ count });
    // Episode after episode, one offer at a time: piled up, they hide the page.
    if (offered !== null) toast.dismiss(offered);
    offered = toast.action(
      message,
      {
        label: m.common_undo(),
        onSelect: () => {
          heardNow.clear();
          undoMut.mutate({
            deleteListenIds: createdIds,
            restore: removed,
            startedEntry: started ? options.entry()?.id : undefined,
          });
        },
      },
      "success",
    );
  }

  const listenMut = createApiMutation(() => ({
    mutate: (body: {
      action: EpisodeListenBatchAction;
      episodeIds: string[];
    }) => batchEpisodeListens(body),
    onSuccess: (result, { action, episodeIds }) => {
      // One episode ticked says so itself, and unticks the same way; but
      // unticking wouldn't put a show it started back to listen.
      const single = action === "listen" && episodeIds.length === 1;
      if (single && !result.started) return;
      offerUndo(result);
    },
    onError: () => heardNow.clear(),
    invalidates: touched,
    errorToast: true,
  }));

  const throughMut = createApiMutation(() => ({
    mutate: (episodeId: string) => listenThrough(episodeId),
    onSuccess: offerUndo,
    invalidates: touched,
    errorToast: true,
  }));

  return {
    get busy(): boolean {
      return listenMut.loading || throughMut.loading;
    },
    /** Marked a moment ago. */
    get justHeard(): string | null {
      return justHeard;
    },
    /** The XP it earned, for the episode that earned it. */
    gainOf: (episodeId: string) =>
      lastHeard === episodeId ? gain.current : null,
    isHeard: (episodeId: string, heard: boolean) =>
      heard || heardNow.has(episodeId),
    act(action: EpisodeListenBatchAction, episodeIds: string[]) {
      for (const id of episodeIds) {
        if (action === "listen") heardNow.add(id);
        else if (action === "unlisten") heardNow.delete(id);
      }

      if (action === "listen" && episodeIds.length === 1) {
        const [id] = episodeIds;
        justHeard = lastHeard = id;
        tapFeedback();
        setTimeout(() => {
          if (justHeard === id) justHeard = null;
        }, REWARD_MS);
      }

      listenMut.mutate({ action, episodeIds });
    },
    through: (episodeId: string) => throughMut.mutate(episodeId),
  };
}

export type EpisodeListening = ReturnType<typeof createEpisodeListening>;
