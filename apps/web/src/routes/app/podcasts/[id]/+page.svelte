<script lang="ts">
  import { page } from "$app/state";
  import { keys } from "#lib/api/keys.js";
  import {
    deletePodcastEntry,
    getPodcastDetail,
    updatePodcastEntry,
    upsertPodcastEntry,
  } from "#lib/api/podcasts.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { podcastWork } from "#lib/chat/work-search.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import {
    PODCAST_STATUS_DESC,
    PODCAST_STATUS_META,
    PODCAST_STATUS_ORDER,
    PODCAST_STATUS_SEG_ACTIVE,
  } from "#lib/constants/status-labels.js";
  import { createEntryTrackingMutations } from "#lib/library/entry-tracking-mutations.svelte.js";
  import NoteField from "#lib/library/NoteField.svelte";
  import { getStatusCorrections } from "#lib/library/status-corrections.js";
  import StatusCorrectionModal from "#lib/library/StatusCorrectionModal.svelte";
  import TrackingStatusBadge from "#lib/library/TrackingStatusBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import WorkFriendsStrip from "#lib/social/WorkFriendsStrip.svelte";
  import WorkSocialSection from "#lib/social/WorkSocialSection.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import DetailHeroSkeleton from "#lib/ui/DetailHeroSkeleton.svelte";
  import { buildGallery } from "#lib/ui/gallery.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import DetailsCard from "#lib/work/DetailsCard.svelte";
  import ShareWorkModal from "#lib/work/ShareWorkModal.svelte";
  import WorkActionBar from "#lib/work/WorkActionBar.svelte";
  import WorkHero from "#lib/work/WorkHero.svelte";
  import WorkTrackingFold from "#lib/work/WorkTrackingFold.svelte";
  import PodcastEpisodes from "./components/PodcastEpisodes.svelte";
  import { podcastFacts } from "./components/podcast-facts.js";
  import PodcastPage from "./components/PodcastPage.svelte";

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

  const tracking = createEntryTrackingMutations({
    detailKey: () => detailKey,
    detail: () => detail,
    entryId: (): string | undefined => entry?.id,
    upsert: (d) =>
      upsertPodcastEntry({
        source: d.source,
        sourceId: d.sourceId,
        status: "TO_LISTEN",
      }),
    update: (entryId, changes: Parameters<typeof updatePodcastEntry>[1]) =>
      updatePodcastEntry(entryId, changes),
    remove: deletePodcastEntry,
  });
  const { addMut, patchMut } = tracking;
  // The tracking mutations hide an entry while its removal can be undone.
  const entry = $derived.by(() => tracking.shown(detail?.entry));
  const saving = $derived(addMut.loading || patchMut.loading);
  const facts = $derived(detail ? podcastFacts(detail) : []);

  let compact = $state(false);
  let sharing = $state(false);
  let enlarged = $state(false);
  let statusEditorOpen = $state(false);
</script>

<svelte:head>
  <title
    >{detail
      ? `${detail.title} · ${m.common_loomkeep()}`
      : m.common_loomkeep()}</title>
</svelte:head>

{#if error}
  <div class="mx-auto max-w-4xl px-5 py-6 md:px-8">
    <Banner variant="error">{error}</Banner>
    <a href="/app/podcasts" onclick={goBack} class="btn btn-ghost mt-4">
      ← {m.common_Podcasts()}
    </a>
  </div>
{/if}

{#if detail && isUiV2()}
  <PodcastPage
    {detail}
    {entry}
    {saving}
    {facts}
    source={SOURCE}
    onAdd={() => addMut.mutate()}
    onPatch={(changes) => patchMut.mutate(changes)}
    onRemove={tracking.remove}
    onShare={() => (sharing = true)}
    onEnlarge={() => (enlarged = true)} />
{:else if detail}
  <WorkHero
    title={detail.title}
    backdropUrl={null}
    coverUrl={detail.coverUrl}
    square
    backHref="/app/podcasts"
    backLabel={m.common_Podcasts()}
    onEnlargeCover={() => (enlarged = true)}
    onCompactChange={(value) => (compact = value)}>
    {#snippet pills()}
      <span
        class="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">
        {m.podcast_kind()}
      </span>
      {#if entry}
        <TrackingStatusBadge domain="PODCASTS" status={entry.status} onImage />
      {/if}
    {/snippet}
    {#if detail.author}
      <p class="font-display mt-1.5 font-semibold text-white/90">
        {detail.author}
      </p>
    {/if}
    {#if entry}
      <div class="mt-2.5 flex flex-wrap gap-1.5">
        <MyRatingBadge
          targetType="PODCAST"
          targetId={entry.podcast.id}
          workTitle={detail.title}
          workMeta={detail.author ?? ""}
          workImageUrl={detail.coverUrl}
          overlay />
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <FriendsRatingChip
            targetType="PODCAST"
            targetId={detail.commentTargetId}
            overlay />
        {/if}
      </div>
    {/if}
  </WorkHero>

  <WorkActionBar
    tracked={!!entry}
    status={entry ? PODCAST_STATUS_META[entry.status].label : undefined}
    statusTone={entry?.status === "DROPPED"
      ? "danger"
      : entry?.status === "LISTENED"
        ? "success"
        : "accent"}
    {compact}
    title={detail.title}
    {saving}
    favorite={entry?.favorite}
    listTarget={entry ? { type: "PODCAST", id: entry.podcast.id } : undefined}
    actions={entry
      ? [
          {
            label: m.tracking_correct_status(),
            icon: "edit" as const,
            onSelect: () => (statusEditorOpen = true),
          },
        ]
      : []}
    onAdd={() => addMut.mutate()}
    onToggleFavorite={() =>
      entry && patchMut.mutate({ favorite: !entry.favorite })}
    onShare={() => (sharing = true)}
    onRemove={tracking.remove}>
    {#snippet socialActions()}
      {#if appConfig.socialEnabled && detail.commentTargetId}
        <CommentsPanel
          targetType="PODCAST"
          targetId={detail.commentTargetId}
          title={detail.title}
          canParticipate={!!entry}
          compact />
      {/if}
    {/snippet}
  </WorkActionBar>

  <div
    class="mx-auto max-w-5xl px-5 pb-6 md:grid md:grid-cols-[minmax(0,1fr)_17rem] md:items-start md:gap-x-10 md:px-8 md:pb-10">
    <div class="min-w-0">
      {#if appConfig.socialEnabled && detail.commentTargetId}
        <WorkFriendsStrip
          domain="PODCASTS"
          targetType="PODCAST"
          targetId={detail.commentTargetId}
          revision={entry?.status ?? ""} />
      {/if}

      {#if entry && entry.status !== "LISTENED"}
        <div class="mt-6 flex flex-wrap gap-2.5">
          {#if entry.status !== "LISTENING"}
            <button
              type="button"
              class="btn btn-primary"
              disabled={saving}
              onclick={() => patchMut.mutate({ status: "LISTENING" })}>
              <Icon name="play" class="h-4 w-4" />
              {m.podcast_start_listening()}
            </button>
          {/if}
          <button
            type="button"
            class="btn btn-ghost border-border border"
            disabled={saving}
            onclick={() => patchMut.mutate({ status: "LISTENED" })}>
            <Icon name="check" class="h-4 w-4" />
            {m.podcast_mark_listened()}
          </button>
        </div>
      {/if}

      {#if detail.overview}
        <div class="mt-6 max-w-2xl" lang={detail.language ?? undefined}>
          <ClampedText
            text={detail.overview}
            lines={layout.compact ? 3 : 6}
            class="text-dim whitespace-pre-line" />
        </div>
      {/if}

      <div class="mt-8">
        <PodcastEpisodes {detail} source={SOURCE} {entry} />
      </div>

      {#if entry}
        <WorkTrackingFold summary={m.library_col_notes()}>
          {#key entry.id}
            <NoteField
              value={entry.notes}
              placeholder={m.music_note_placeholder()}
              onChange={(notes) => patchMut.mutate({ notes })} />
          {/key}
        </WorkTrackingFold>
      {/if}

      {#if facts.length > 0}
        <div class="mt-8 md:hidden">{@render detailsPanel()}</div>
      {/if}

      <WorkSocialSection
        targetType="PODCAST"
        reviewTargetId={entry?.podcast.id ?? null}
        commentTargetId={detail.commentTargetId}
        title={detail.title}
        meta={detail.author ?? ""}
        imageUrl={detail.coverUrl}
        canParticipate={!!entry}
        finished={entry?.status === "LISTENED"} />
    </div>
    {#if facts.length > 0}
      <aside class="hidden md:sticky md:top-20 md:mt-6 md:block">
        {@render detailsPanel()}
      </aside>
    {/if}
  </div>

  {#if statusEditorOpen && entry}
    <StatusCorrectionModal
      onclose={() => (statusEditorOpen = false)}
      statuses={getStatusCorrections(PODCAST_STATUS_ORDER, entry.status)}
      current={entry.status}
      disabled={saving}
      meta={PODCAST_STATUS_META}
      desc={PODCAST_STATUS_DESC}
      activeClass={PODCAST_STATUS_SEG_ACTIVE}
      onSelect={(status) => {
        statusEditorOpen = false;
        patchMut.mutate({ status });
      }} />
  {/if}
{:else if !error}
  <DetailHeroSkeleton
    backHref="/app/podcasts"
    backLabel={m.common_Podcasts()}
    cover
    square />
{/if}

{#snippet detailsPanel()}
  <DetailsCard>
    {#each facts as fact (fact.label)}
      <div>
        <dt class="timecode text-xs">{fact.label}</dt>
        <dd class="mt-0.5 text-sm">
          {#if fact.href}
            <a
              href={fact.href}
              target="_blank"
              rel="noopener noreferrer"
              class="link-accent break-words">
              {fact.value} ↗
            </a>
          {:else}
            {fact.value}
          {/if}
        </dd>
      </div>
    {/each}
  </DetailsCard>
{/snippet}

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
