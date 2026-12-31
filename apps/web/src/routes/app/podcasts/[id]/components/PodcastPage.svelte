<script lang="ts">
  import type {
    PodcastDetailDto,
    PodcastEntryDto,
  } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { getPodcastProgress } from "#lib/api/podcasts.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import {
    PODCAST_STATUS_DESC,
    PODCAST_STATUS_META,
    PODCAST_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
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
  import { joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { genreLabel } from "#lib/work/genre-label.js";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import { workPath } from "@loomkeep/shared/rules";
  import { fly } from "svelte/transition";
  import { createEpisodeListening } from "./episode-listening.svelte";
  import EpisodeWave from "./EpisodeWave.svelte";
  import ListeningFigures from "./ListeningFigures.svelte";
  import NextEpisode from "./NextEpisode.svelte";
  import PodcastEpisodes from "./PodcastEpisodes.svelte";
  import { podcastFacts } from "./podcast-facts";
  import { podcastProgress, usualSeconds } from "./podcast-progress";
  import { podcastRhythm, silentSince } from "./podcast-rhythm";

  // A podcast's page. The route keeps the show and the entry's mutations; this
  // reads where the viewer stands in it, and lays it all out.
  let {
    detail,
    entry,
    saving,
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
    source: string;
    onAdd: (status: "LISTENING" | "TO_LISTEN") => void;
    onPatch: (
      changes: Partial<
        Pick<
          PodcastEntryDto,
          "status" | "favorite" | "notes" | "episodeAlertsEnabled"
        >
      >,
    ) => void;
    onRemove: () => void;
    onShare: () => void;
    onEnlarge: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const listened = $derived(entry?.status === "LISTENED");

  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "PODCAST",
          id: detail.commentTargetId,
          revision: entry?.status ?? "",
        }
      : null,
  );

  const progressQuery = createApiQuery(() => ({
    key: keys.podcasts.progress(source, detail.sourceId),
    fetch: () => getPodcastProgress(source, detail.sourceId),
  }));
  const progress = $derived(progressQuery.data);
  const now = new Date();
  const rhythm = $derived(progress && podcastRhythm(progress.wave, now));
  const words = $derived(
    progress && podcastProgress(progress, entry, rhythm?.label ?? null),
  );
  const caughtUp = $derived(entry?.status === "LISTENING" && !!words?.done);
  const facts = $derived(
    podcastFacts(detail, {
      rhythm: rhythm?.label ?? null,
      usualSec: progress ? usualSeconds(progress.wave) : null,
    }),
  );

  const listening = createEpisodeListening({
    entry: () => entry,
    detailKey: () => keys.podcasts.detail(source, detail.sourceId),
  });
  let list = $state<ReturnType<typeof PodcastEpisodes>>();

  // The cover gleams when the last waiting episode is heard here.
  let gleams = $state(0);
  let caughtUpBefore: boolean | null = null;
  $effect(() => {
    if (!progress) return;
    if (caughtUpBefore === false && caughtUp) gleams++;
    caughtUpBefore = caughtUp;
  });

  // The bell only feeds the release summary: without one, it would do nothing.
  const digestOff = $derived(releaseDigestOff());
  const bell = $derived.by((): WorkAction => {
    const on = !!entry?.episodeAlertsEnabled;
    return {
      label: on ? m.work_alerts_on() : m.work_notify_me(),
      icon: "bell",
      quiet: true,
      pressed: on,
      disabled: digestOff,
      hint: digestOff
        ? m.release_alerts_channels_off()
        : m.podcast_alerts_hint(),
      onSelect: () => onPatch({ episodeAlertsEnabled: !on }),
    };
  });

  // Following a show is the long run: finishing it stays in the status menu.
  const primary = $derived.by((): WorkAction => {
    if (!entry) {
      return {
        label: m.common_follow(),
        icon: "plus",
        onSelect: () => onAdd("LISTENING"),
      };
    }
    return entry.status === "LISTENING"
      ? bell
      : {
          label: m.common_follow(),
          icon: "plus",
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
          ...(entry.status === "LISTENING" ? [] : [bell]),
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
  done={!!words?.done}
  {gleams}
  backHref="/app/podcasts"
  backLabel={m.common_Podcasts()}
  summary={joinMeta(
    entry && PODCAST_STATUS_META[entry.status].label,
    entry?.status === "LISTENING" ? words?.title : null,
  )}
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
    <p class="mt-1">{detail.genres.slice(0, 3).map(genreLabel).join(", ")}</p>
  {/if}
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry}
      <MyRatingBadge
        targetType="PODCAST"
        targetId={entry.podcast.id}
        workTitle={detail.title}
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
      {#snippet secondary({ bar })}
        {#if !entry && !bar}
          <button
            type="button"
            class="btn btn-ghost h-12 gap-2 px-5 max-md:flex-1 max-md:px-3"
            title={PODCAST_STATUS_DESC.TO_LISTEN}
            disabled={saving}
            onclick={() => onAdd("TO_LISTEN")}>
            <Icon name="podcast" class="h-5 w-5 shrink-0 max-md:hidden" />
            <span class="truncate">{m.podcast_add_for_later()}</span>
          </button>
        {/if}
      {/snippet}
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

{#snippet standing()}
  {#if progress && words && progress.wave.length > 0}
    <section aria-label={m.common_progress()}>
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {#key words.title}
          <p
            class="font-display text-3xl leading-tight font-extrabold tracking-tight {words.done
              ? 'text-success'
              : ''}"
            in:fly={{ y: reduced ? 0 : 6, duration: reduced ? 0 : 200 }}>
            {words.title}
          </p>
        {/key}
        {#if words.text}<p class="text-soft">{words.text}</p>{/if}
      </div>
      <div class="mt-3.5">
        <EpisodeWave
          wave={progress.wave}
          hasEarlier={progress.hasEarlier}
          tracked={!!entry}
          done={words.done}
          isHeard={listening.isHeard}
          justHeard={listening.justHeard}
          onOpen={(id) => list?.reveal(id)} />
      </div>
    </section>
  {:else if progressQuery.loading}
    <div aria-hidden="true">
      <div class="skeleton h-8 w-44 rounded-lg"></div>
      <div class="skeleton mt-4 h-23 rounded-xl md:h-31"></div>
      <div class="h-12"></div>
    </div>
  {/if}
{/snippet}

{#snippet nextUp()}
  {#if entry && progress && (progress.next || caughtUp)}
    <NextEpisode
      next={progress.next}
      {caughtUp}
      usualDay={rhythm?.weekday ?? null}
      silentSince={silentSince(progress.wave, now)}
      coverUrl={detail.coverUrl}
      language={detail.language}
      {listening}
      quiet={entry.status !== "LISTENING"} />
  {/if}
{/snippet}

{#snippet episodes()}
  <PodcastEpisodes
    bind:this={list}
    {detail}
    {source}
    {entry}
    {listening}
    ready={!progressQuery.loading} />
{/snippet}

{#snippet side()}
  {#if entry && progress && progress.heard > 0}
    <ListeningFigures {progress} since={entry.startedAt ?? entry.createdAt} />
  {/if}
  {#if entry}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="PODCAST"
        targetId={entry.podcast.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
  {#if detail.commentTargetId}
    <FriendsBlock domain="PODCASTS" data={friendsQuery.data} />
  {/if}
  {#if entry}
    {#key entry.id}
      <TrackingBlock
        note={entry.notes}
        placeholder={m.music_note_placeholder()}
        onNoteChange={(notes) => onPatch({ notes })} />
    {/key}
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
                class="ink-link decoration-dim/50 hover:text-accent break-words underline underline-offset-4 transition-colors hover:decoration-current">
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
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  <div class="mt-9 md:mt-10">{@render standing()}</div>
  {#if layout.oneColumn}
    <div class="mt-7 flex flex-col gap-10">
      {@render nextUp()}
      {@render about()}
      {@render episodes()}
      {@render side()}
      {@render talk()}
    </div>
  {:else}
    <div class="mt-8 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {@render nextUp()}
        {@render about()}
        {@render episodes()}
        {@render talk()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">{@render side()}</aside>
    </div>
  {/if}
</div>
