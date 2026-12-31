<script lang="ts">
  import { page } from "$app/state";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import {
    deletePodcastEntry,
    getPodcastDetail,
    updatePodcastEntry,
    upsertPodcastEntry,
  } from "#lib/api/podcasts.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { podcastWork } from "#lib/chat/work-search.js";
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import PageError from "#lib/ui/PageError.svelte";
  import { landing } from "#lib/share/shared-poster.svelte.js";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import { buildGallery } from "#lib/ui/gallery.js";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";
  import PodcastPage from "./components/PodcastPage.svelte";

  import type { PodcastStatus } from "@loomkeep/shared/enums";

  // Podcast Index is the only podcast source today; the route carries just the id.
  const SOURCE = "podcast_index";

  const id = $derived(page.params.id ?? "");
  const detailKey = $derived(keys.podcasts.detail(SOURCE, id));
  const detailQuery = createApiQuery(() => ({
    key: detailKey,
    fetch: () => getPodcastDetail(SOURCE, id),
    enabled: !!id,
  }));
  const detail = $derived(detailQuery.data);
  const error = $derived(detailQuery.error);

  // Followed from the start, or only kept for later.
  let addAs: PodcastStatus = "LISTENING";
  const tracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertPodcastEntry({
        source: d.source,
        sourceId: d.sourceId,
        status: addAs,
      }),
    update: async (
      entryId,
      changes: Parameters<typeof updatePodcastEntry>[1],
    ) => {
      const { episodesSetAside } = await updatePodcastEntry(entryId, changes);
      if (episodesSetAside > 0) offerMissed(entryId, episodesSetAside);
    },
    remove: deletePodcastEntry,
  });
  const { addMut, patchMut } = tracking;

  // Taken up again, a show starts afresh: the way back to all it brought out
  // meanwhile. The toast can outlive the page: it names its own entry.
  const countMissedMut = createApiMutation(() => ({
    mutate: (entryId: string) =>
      updatePodcastEntry(entryId, { countMissed: true }),
    invalidates: invalidate.libraryEntry(detailKey),
    errorToast: true,
  }));
  function offerMissed(entryId: string, count: number) {
    toast.action(
      count === 1
        ? m.podcast_set_aside_one()
        : m.podcast_set_aside_many({ count }),
      {
        label: m.podcast_set_aside_keep(),
        onSelect: () => countMissedMut.mutate(entryId),
      },
    );
  }

  // The tracking mutations hide an entry while its removal can be undone.
  const entry = $derived.by(() => tracking.shown(detail?.entry));
  const saving = $derived(addMut.loading || patchMut.loading);

  let sharing = $state(false);
  let enlarged = $state(false);
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <PageError
    message={error}
    stale={!!detail}
    icon="podcast"
    backHref="/app/podcasts" />
{/if}

{#if detail && !landing.held}
  <PodcastPage
    {detail}
    {entry}
    {saving}
    source={SOURCE}
    onAdd={(status) => {
      addAs = status;
      addMut.mutate();
    }}
    onPatch={(changes) => patchMut.mutate(changes)}
    onRemove={tracking.remove}
    onShare={() => (sharing = true)}
    onEnlarge={() => (enlarged = true)} />
{:else if !error}
  <DetailHeroSkeleton
    backHref="/app/podcasts"
    backLabel={m.common_Podcasts()}
    cover
    square />
{/if}

{#if detail && sharing}
  <ShareWorkModal
    work={podcastWork(detail)}
    sendable={true}
    onclose={() => (sharing = false)} />
{/if}

{#if detail?.coverUrl && enlarged}
  <Lightbox
    images={buildGallery(detail.title, [{ src: detail.coverUrl }], false)}
    index={0}
    onClose={() => (enlarged = false)} />
{/if}
