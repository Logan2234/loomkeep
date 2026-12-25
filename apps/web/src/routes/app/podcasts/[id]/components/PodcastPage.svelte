<script lang="ts">
  import type {
    PodcastDetailDto,
    PodcastEntryDto,
  } from "#lib/api/generated/contracts.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import {
    PODCAST_STATUS_DESC,
    PODCAST_STATUS_META,
    PODCAST_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
  import NoteField from "#lib/library/NoteField.svelte";
  import { getStatusCorrections } from "#lib/library/status-corrections.js";
  import { m } from "#lib/paraglide/messages.js";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import ReviewsSection from "#lib/reviews/ReviewsSection.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import { createWorkFriends } from "#lib/social/work-friends-query.svelte.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import { workPath } from "@loomkeep/shared/rules";
  import PodcastEpisodes from "./PodcastEpisodes.svelte";
  import type { PodcastFact } from "./podcast-facts";

  // A podcast's page in the V2. The route keeps the query and the mutations;
  // this lays them out.
  let {
    detail,
    entry,
    saving,
    facts,
    source,
    onAdd,
    onPatch,
    onRemove,
    onShare,
    onEnlarge,
  }: {
    detail: PodcastDetailDto;
    entry: PodcastEntryDto | null;
    saving: boolean;
    facts: PodcastFact[];
    source: string;
    onAdd: () => void;
    onPatch: (
      changes: Partial<Pick<PodcastEntryDto, "status" | "favorite" | "notes">>,
    ) => void;
    onRemove: () => void;
    onShare: () => void;
    onEnlarge: () => void;
  } = $props();

  const listened = $derived(entry?.status === "LISTENED");
  const meta = $derived(detail.author ?? "");

  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "PODCAST",
          id: detail.commentTargetId,
          revision: entry?.status ?? "",
        }
      : null,
  );

  // Following a show is the long run: finishing it stays in the status menu.
  const primary = $derived.by((): WorkAction => {
    if (!entry) {
      return { label: m.library_add(), icon: "plus", onSelect: onAdd };
    }
    return entry.status === "LISTENING"
      ? {
          label: m.podcast_mark_listened(),
          icon: "check",
          quiet: true,
          onSelect: () => onPatch({ status: "LISTENED" }),
        }
      : {
          label: m.podcast_start_listening(),
          icon: "play",
          quiet: listened,
          onSelect: () => onPatch({ status: "LISTENING" }),
        };
  });

  const statusActions = $derived(
    entry
      ? getStatusCorrections(PODCAST_STATUS_ORDER, entry.status).map(
          (status): WorkAction => ({
            label: PODCAST_STATUS_META[status].label,
            icon: STATUS_LOOKS.PODCASTS[status].icon,
            hint: PODCAST_STATUS_DESC[status],
            onSelect: () => onPatch({ status }),
          }),
        )
      : [],
  );

  const menu = $derived<WorkAction[]>(
    entry
      ? [
          {
            label: m.tracking_remove(),
            icon: "trash",
            danger: true,
            onSelect: onRemove,
          },
        ]
      : [],
  );
</script>

<WorkStage
  title={detail.title}
  backdropUrl={null}
  coverUrl={detail.coverUrl}
  square
  done={listened}
  backHref="/app/podcasts"
  backLabel={m.common_Podcasts()}
  summary={entry ? PODCAST_STATUS_META[entry.status].label : ""}
  onEnlargeCover={onEnlarge}>
  {#snippet pills()}
    {#if entry}
      <StatusPill
        domain="PODCASTS"
        status={entry.status}
        label={PODCAST_STATUS_META[entry.status].label}
        hint={PODCAST_STATUS_DESC[entry.status]}
        actions={statusActions} />
    {/if}
    <span class="stage-pill">{m.podcast_kind()}</span>
  {/snippet}

  {#if detail.author}<p class="text-soft mt-2.5">{detail.author}</p>{/if}
  {#if detail.genres.length > 0}
    <p class="mt-1">{detail.genres.slice(0, 3).join(", ")}</p>
  {/if}
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry}
      <MyRatingBadge
        targetType="PODCAST"
        targetId={entry.podcast.id}
        workTitle={detail.title}
        workMeta={meta}
        workImageUrl={detail.coverUrl} />
    {/if}
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <FriendsRatingChip
        targetType="PODCAST"
        targetId={detail.commentTargetId} />
    {/if}
  </div>

  {#snippet actions({ bar })}
    <WorkActions
      {bar}
      {primary}
      listTarget={{
        type: "PODCAST",
        id: entry?.podcast.id ?? detail.commentTargetId,
        href: workPath({ domain: "PODCASTS", sourceId: detail.sourceId }),
      }}
      listInFull
      favorite={entry?.favorite}
      {saving}
      onToggleFavorite={() => onPatch({ favorite: !entry?.favorite })}
      {onShare}
      {menu}>
      {#snippet discussion()}
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <CommentsPanel
            targetType="PODCAST"
            targetId={detail.commentTargetId}
            title={detail.title}
            canParticipate={!!entry}
            stage />
        {/if}
      {/snippet}
    </WorkActions>
  {/snippet}
</WorkStage>

{#snippet about()}
  {#if detail.overview}
    <SideBlock title={m.work_about()}>
      <div lang={detail.language ?? undefined}>
        <ClampedText
          text={detail.overview}
          lines={layout.compact ? 4 : 8}
          class="text-soft max-w-prose whitespace-pre-line" />
      </div>
    </SideBlock>
  {/if}
{/snippet}

{#snippet side()}
  {#if entry}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="PODCAST"
        targetId={entry.podcast.id}
        workTitle={detail.title}
        workMeta={meta}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
  {#if detail.commentTargetId}
    <FriendsBlock
      domain="PODCASTS"
      targetType="PODCAST"
      targetId={detail.commentTargetId}
      data={friendsQuery.data} />
  {/if}
  {#if entry}
    <TrackingBlock
      note={entry.notes}
      onNoteChange={(notes) => onPatch({ notes })}>
      {#key entry.id}
        <NoteField
          value={entry.notes}
          placeholder={m.music_note_placeholder()}
          onChange={(notes) => onPatch({ notes })} />
      {/key}
    </TrackingBlock>
  {/if}
  {#if facts.length > 0}
    <SideBlock title={m.common_details()}>
      <dl>
        {#each facts as fact (fact.label)}
          <DetailRow label={fact.label}>
            {#if fact.href}
              <a
                href={fact.href}
                target="_blank"
                rel="noopener noreferrer"
                class="decoration-dim/50 hover:text-accent break-words underline underline-offset-4 transition-colors hover:decoration-current">
                {fact.value} ↗
              </a>
            {:else}
              {fact.value}
            {/if}
          </DetailRow>
        {/each}
      </dl>
    </SideBlock>
  {/if}
{/snippet}

{#snippet talk()}
  <div class="grid gap-x-10 gap-y-9 lg:grid-cols-2 [&>*]:min-w-0">
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <DiscussionPreview
        targetType="PODCAST"
        targetId={detail.commentTargetId}
        title={detail.title}
        canParticipate={!!entry}
        finished={listened} />
    {/if}
    {#if entry}
      <ReviewsSection
        targetType="PODCAST"
        targetId={entry.podcast.id}
        workTitle={detail.title}
        workMeta={meta}
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if layout.compact}
    <div class="mt-9 flex flex-col gap-10">
      {@render about()}
      <PodcastEpisodes {detail} {source} {entry} />
      {@render side()}
      {@render talk()}
    </div>
  {:else}
    <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {@render about()}
        <PodcastEpisodes {detail} {source} {entry} />
        {@render talk()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">{@render side()}</aside>
    </div>
  {/if}
</div>
