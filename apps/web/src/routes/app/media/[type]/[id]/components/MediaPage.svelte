<script lang="ts">
  import { genreLabel } from "#lib/work/genre-label.js";
  import type {
    LibraryEntryDto,
    MediaDetailDto,
    MediaExtrasDto,
  } from "#lib/api/generated/contracts.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import { OMDB_API } from "#lib/constants/external-links.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
  import {
    MEDIA_OWNERSHIP_SOURCES,
    MEDIA_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    MEDIA_STATUS_DESC,
    MEDIA_STATUS_META,
  } from "#lib/constants/status-labels.js";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
  import WatchOffers from "#lib/media/WatchOffers.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import ReviewsSection from "#lib/reviews/ReviewsSection.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import { createWorkFriends } from "#lib/social/work-friends-query.svelte.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import { formatRegion, formatRuntime, joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ExternalRatingChips from "#lib/work/ExternalRatingChips.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import RelatedCarousel from "#lib/work/RelatedCarousel.svelte";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import LoanRow from "#lib/work/stage/LoanRow.svelte";
  import OwnershipRow from "#lib/work/stage/OwnershipRow.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import { friendsOnBar } from "#lib/work/stage/work-progress.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkProgress from "#lib/work/stage/WorkProgress.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import { isDormant, isGhost, workPath } from "@loomkeep/shared/rules";
  import type { ComponentProps } from "svelte";
  import CastSection from "./CastSection.svelte";
  import EpisodesSection from "./EpisodesSection.svelte";
  import { movieProgress, seriesProgress } from "./media-progress";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import ViewingsBlock from "./ViewingsBlock.svelte";
  import SagaSection from "./SagaSection.svelte";

  // A film's, a series' or an anime's page. The route keeps the
  // queries and the mutations; this lays them out.
  type Patch = Partial<
    Pick<
      LibraryEntryDto,
      "status" | "rewatching" | "favorite" | "notes" | "ownershipSource"
    >
  > &
    Record<string, unknown>;

  let {
    detail,
    extras,
    entry,
    upcoming,
    estimatedEnd,
    saving,
    seasons,
    onAdd,
    onPatch,
    onRemove,
    onAddReplay,
    onAddPastReplay,
    onRemoveReplay,
    onToggleMovieAlerts,
    onToggleEpisodeAlerts,
    onShare,
    onTrailer,
    onEnlargeCover,
    reload,
  }: {
    detail: MediaDetailDto;
    extras: MediaExtrasDto | undefined;
    /** Its replays are the ones on screen, removals still undoable left out. */
    entry: LibraryEntryDto | null;
    upcoming: boolean;
    estimatedEnd: string | null;
    saving: boolean;
    seasons: ComponentProps<typeof EpisodesSection>["seasons"];
    onAdd: () => void;
    onPatch: (changes: Patch) => void;
    onRemove: () => void;
    onAddReplay: () => void;
    /** A rewatch from before, by the date it ended, null when unknown. */
    onAddPastReplay: (finishedAt: string | null) => void;
    onRemoveReplay: (id: string) => void;
    onToggleMovieAlerts: () => void;
    onToggleEpisodeAlerts: () => void;
    onShare: () => void;
    onTrailer?: () => void;
    onEnlargeCover: () => void;
    reload: () => Promise<void>;
  } = $props();

  const isMovie = $derived(detail.type === "MOVIE");
  const digestOff = $derived(releaseDigestOff());
  const now = new Date();

  let passed = $state(false);
  let stoppingRewatch = $state(false);
  let gleams = $state(0);
  let episodes = $state<ReturnType<typeof EpisodesSection>>();
  const next = $derived(episodes?.upNext() ?? null);
  const shownSeasons = $derived(episodes?.shownSeasons() ?? seasons);

  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "MEDIA",
          id: detail.commentTargetId,
          revision: `${entry?.status}:${entry?.progress?.watchedEpisodes}`,
        }
      : null,
  );

  const progress = $derived(
    isMovie || upcoming
      ? movieProgress(detail, entry, upcoming, now)
      : entry
        ? seriesProgress(
            { ...detail, seasons: shownSeasons },
            entry,
            estimatedEnd,
            now,
          )
        : null,
  );
  const finished = $derived(entry?.status === "COMPLETED");
  const dormant = $derived(entry ? isDormant(entry) : false);
  const ghost = $derived(entry ? isGhost(entry) : false);

  // Nothing seen yet: dropping it never interrupted anything to resume.
  const neverStarted = $derived(
    isMovie || (entry?.progress?.watchedEpisodes ?? 0) === 0,
  );

  const primary = $derived.by((): WorkAction | null => {
    if (!entry) {
      return {
        label: m.library_add(),
        icon: "plus",
        onSelect: onAdd,
      };
    }

    if (isMovie && upcoming) {
      const on = !!entry.movieReleaseAlertsEnabled;
      return {
        label: on ? m.work_alerts_on() : m.work_notify_me(),
        icon: "bell",
        quiet: on,
        pressed: on,
        disabled: digestOff,
        hint: digestOff ? m.release_alerts_channels_off() : undefined,
        onSelect: onToggleMovieAlerts,
      };
    }

    if (isMovie) {
      return finished
        ? {
            label: m.work_seen_again(),
            icon: "refresh",
            quiet: true,
            onSelect: onAddReplay,
          }
        : {
            label: m.media_episode_watched(),
            icon: "check",
            onSelect: () =>
              entry.rewatching
                ? onAddReplay()
                : onPatch({ status: "COMPLETED" }),
          };
    }

    if (entry.status === "DROPPED") {
      return {
        label: neverStarted ? m.media_back_to_watch() : m.media_resume(),
        icon: "refresh",
        onSelect: () => onPatch({ status: "WATCHING" }),
      };
    }

    if (next) {
      return {
        label: m.work_episode_seen({
          season: next.seasonNumber,
          episode: next.episode.number,
        }),
        icon: "check",
        disabled: next.busy,
        onSelect: next.mark,
      };
    }

    if (finished) {
      return {
        label: m.media_rewatch(),
        icon: "refresh",
        quiet: true,
        onSelect: () => onPatch({ rewatching: true }),
      };
    }

    if (detail.airingFinished) return null;
    return {
      label: entry.episodeAlertsMuted ? m.work_notify_me() : m.work_alerts_on(),
      icon: "bell",
      quiet: true,
      pressed: !entry.episodeAlertsMuted,
      disabled: digestOff,
      hint: digestOff ? m.release_alerts_channels_off() : undefined,
      onSelect: onToggleEpisodeAlerts,
    };
  });

  const statusActions = $derived.by((): WorkAction[] => {
    if (!entry || upcoming) return [];
    const actions: WorkAction[] = [];
    if (entry.status === "DROPPED") {
      actions.push({
        label: neverStarted ? m.media_back_to_watch() : m.media_resume(),
        icon: "refresh",
        onSelect: () => onPatch({ status: "WATCHING" }),
      });
    } else if (!finished && !entry.rewatching) {
      actions.push({
        label: m.media_drop_tracking(),
        icon: "archive",
        onSelect: () => onPatch({ status: "DROPPED" }),
      });
    }
    if (isMovie) {
      if (entry.rewatching) {
        actions.push({
          label: m.media_rewatch_movie_stop(),
          icon: "x",
          onSelect: () => onPatch({ rewatching: false }),
        });
      } else if (finished) {
        actions.push(
          {
            label: m.media_rewatch_movie_start(),
            icon: "refresh",
            onSelect: () => onPatch({ rewatching: true }),
          },
          {
            label: m.media_mark_unwatched(),
            icon: "x",
            onSelect: () => onPatch({ status: "PLANNED" }),
          },
        );
      }
    } else if (entry.rewatching) {
      actions.push(
        {
          label: m.media_rewatch_finish(),
          icon: "check",
          hint: m.media_rewatch_finish_hint(),
          onSelect: () => onPatch({ rewatching: false, rewatchDone: true }),
        },
        {
          label: m.media_rewatch_stop(),
          icon: "x",
          onSelect: () => (stoppingRewatch = true),
        },
      );
    } else if (entry.status === "UP_TO_DATE") {
      // Completed, it is the page's main action; here that one is the alerts.
      actions.unshift({
        label: m.media_rewatch(),
        icon: "refresh",
        onSelect: () => onPatch({ rewatching: true }),
      });
    }
    return actions;
  });

  const menu = $derived.by((): WorkAction[] => {
    if (!entry) return [];
    const hint = digestOff ? m.release_alerts_channels_off() : undefined;
    return [
      ...(isMovie && entry.movieReleaseAlertsEnabled && !upcoming
        ? [
            {
              label: m.media_movie_reminder_cancel(),
              icon: "bell-off" as const,
              disabled: digestOff,
              hint,
              onSelect: onToggleMovieAlerts,
            },
          ]
        : []),
      ...(!isMovie && !detail.airingFinished
        ? [
            {
              label: entry.episodeAlertsMuted
                ? m.media_unmute_episode_alerts()
                : m.media_mute_episode_alerts(),
              icon: entry.episodeAlertsMuted
                ? ("bell" as const)
                : ("bell-off" as const),
              disabled: digestOff,
              hint,
              onSelect: onToggleEpisodeAlerts,
            },
          ]
        : []),
      {
        label: m.tracking_remove(),
        icon: "trash" as const,
        danger: true,
        onSelect: onRemove,
      },
    ];
  });

  const statusLabel = $derived(
    entry
      ? dormant
        ? ghost
          ? m.media_status_ghost()
          : m.media_status_paused()
        : isMovie && finished
          ? m.media_episode_watched()
          : isMovie && entry.rewatching
            ? m.media_movie_rewatching()
            : MEDIA_STATUS_META[entry.status].label
      : "",
  );

  const metaLine = $derived(
    joinMeta(
      detail.year,
      detail.genres.slice(0, 3).map(genreLabel).join(", "),
      isMovie && detail.runtimeMin ? formatRuntime(detail.runtimeMin) : null,
      isMovie && !upcoming ? releasedOn() : null,
      !isMovie && detail.seasons.some((s) => s.episodes.length > 0)
        ? detail.airingFinished
          ? m.media_airing_finished()
          : m.media_airing()
        : null,
    ),
  );

  function releasedOn(): string | null {
    const release = detail.movieRelease;
    if (!release) return null;
    if (!release.localDate) return m.media_release_local_unknown();
    return movieProgress(detail, entry, true, now)!.text!.replace(/\.$/, "");
  }

  /** "16" reads as an age only with its plus; "TV-MA" says it itself. */
  const ageLabel = (rating: string) =>
    /^\d+$/.test(rating) ? `${rating}+` : rating;

  const hasProviders = $derived(
    !!extras &&
      (["flatrate", "free", "ads", "rent", "buy"] as const).some(
        (kind) => extras.watchProviders[kind].length > 0,
      ),
  );
  // Their licence asks for a credit wherever these scores show.
  const hasOmdbRatings = $derived(
    (extras?.ratings ?? []).some((r) =>
      ["IMDb", "RT", "Metacritic"].includes(r.source),
    ),
  );
  const DIRECTED_BY = {
    MOVIE: m.media_directed_by,
    SERIES: m.media_created_by,
    ANIME: m.media_directed_by,
  };
  const hasDetails = $derived(
    !!extras &&
      extras.directors.length +
        extras.networkRefs.length +
        extras.productionCompanyRefs.length >
        0,
  );
</script>

<WorkStage
  title={detail.title}
  backdropUrl={detail.backdropUrl || null}
  coverUrl={detail.coverUrl || null}
  done={!!progress?.done && !upcoming}
  {gleams}
  backHref="/app/media"
  backLabel={m.common_Media()}
  summary={joinMeta(statusLabel, entry && progress ? progress.title : null)}
  bind:passed
  {onEnlargeCover}>
  {#snippet pills()}
    {#if upcoming}
      <span class="stage-pill">
        <Icon name="calendar" class="h-4 w-4" />{m.media_upcoming()}
      </span>
    {:else if entry}
      <StatusPill
        domain="MEDIA"
        status={entry.status}
        label={statusLabel}
        paused={dormant}
        icon={dormant ? (ghost ? "ghost" : "hourglass") : undefined}
        hint={dormant
          ? ghost
            ? m.media_ghost_hint()
            : m.media_dormant_hint()
          : MEDIA_STATUS_DESC[entry.status]}
        actions={statusActions} />
    {/if}
    <span class="stage-pill">{MEDIA_TYPE_LABEL[detail.type]}</span>
    {#if detail.isAdult}
      <span class="stage-pill text-[#ff8b9d]">18+</span>
    {/if}
    {#if extras?.contentRating}
      <span class="stage-pill" title={m.media_official_rating()}>
        {ageLabel(extras.contentRating)}
      </span>
    {/if}
  {/snippet}

  {#if extras?.tagline}
    <p class="text-soft mt-2.5">{extras.tagline}</p>
  {/if}
  <p class="mt-1">{metaLine}</p>
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry && !upcoming}
      <MyRatingBadge
        targetType="MEDIA"
        targetId={entry.mediaItem.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
    <ExternalRatingChips ratings={extras?.ratings ?? []} />
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <FriendsRatingChip targetType="MEDIA" targetId={detail.commentTargetId} />
    {/if}
  </div>

  {#snippet actions({ bar })}
    <WorkActions
      {bar}
      {primary}
      primaryInBar={!next}
      listTarget={{
        type: "MEDIA",
        id: entry?.mediaItem.id ?? detail.commentTargetId,
        href: workPath({
          domain: "MEDIA",
          type: detail.type,
          sourceId: detail.sourceId,
        }),
      }}
      listInFull
      favorite={entry?.favorite}
      {saving}
      onToggleFavorite={() => onPatch({ favorite: !entry?.favorite })}
      {onTrailer}
      {onShare}
      {menu}>
      {#snippet discussion()}
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <CommentsPanel
            targetType="MEDIA"
            targetId={detail.commentTargetId}
            title={detail.title}
            canParticipate={!!entry}
            revealSpoilersByDefault={finished}
            stage />
        {/if}
      {/snippet}
    </WorkActions>
  {/snippet}
</WorkStage>

{#snippet synopsis()}
  {#if detail.overview}
    <SideBlock title={m.media_synopsis()}>
      <ClampedText
        text={detail.overview}
        lines={layout.compact ? 3 : 8}
        class="text-soft" />
    </SideBlock>
  {/if}
{/snippet}

{#snippet episodeList()}
  {#if !isMovie && detail.seasons.length > 0}
    <div>
      <EpisodesSection
        bind:this={episodes}
        {seasons}
        {entry}
        mediaType={detail.type}
        sourceId={detail.sourceId}
        {reload}
        upNextShown={passed}
        onSeasonFinished={() => gleams++} />
    </div>
  {/if}
{/snippet}

{#snippet myRating()}
  {#if entry && !upcoming}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="MEDIA"
        targetId={entry.mediaItem.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
{/snippet}

{#snippet whereToWatch()}
  {#if hasProviders && extras}
    <WatchOffers offers={extras.watchProviders} title={detail.title} />
  {/if}
{/snippet}

{#snippet friends()}
  {#if detail.commentTargetId}
    <FriendsBlock domain="MEDIA" data={friendsQuery.data} />
  {/if}
{/snippet}

{#snippet tracking()}
  {#if entry && !upcoming}
    {#key entry.id}
      <TrackingBlock
        note={entry.notes}
        placeholder={m.media_note_placeholder()}
        onNoteChange={(notes) => onPatch({ notes })}
        seriesHref={isMovie
          ? null
          : workPath({
              domain: "MEDIA",
              type: detail.type,
              sourceId: detail.sourceId,
            })}>
        {#snippet rows()}
          <OwnershipRow
            status={entry.ownershipStatus}
            source={entry.ownershipSource}
            options={MEDIA_OWNERSHIP_STATUS_OPTIONS}
            sourcesByStatus={MEDIA_OWNERSHIP_SOURCES}
            onChange={(status, ownershipSource) =>
              onPatch({ ownershipStatus: status, ownershipSource })} />
          <LoanRow
            status={entry.ownershipStatus}
            loan={entry}
            onChange={onPatch} />
        {/snippet}
        {#snippet extra()}
          {#if entry.timesSeen > 0}
            <ViewingsBlock
              {entry}
              {isMovie}
              {now}
              disabled={saving}
              onAdd={onAddPastReplay}
              onRemove={onRemoveReplay} />
          {/if}
        {/snippet}
      </TrackingBlock>
    {/key}
  {/if}
{/snippet}

{#snippet details()}
  {#if hasDetails && extras}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if extras.directors.length > 0}
          <DetailRow label={DIRECTED_BY[detail.type]()}>
            <CreatorNames refs={extras.directorRefs} />
          </DetailRow>
        {/if}
        {#if extras.networkRefs.length > 0}
          <DetailRow
            label={extras.networkRefs.length > 1
              ? m.creator_networks()
              : m.creator_network()}>
            <CreatorNames refs={extras.networkRefs} studio="NETWORK" />
          </DetailRow>
        {/if}
        {#if extras.productionCompanyRefs.length > 0}
          <DetailRow label={m.creator_production()}>
            <CreatorNames
              refs={extras.productionCompanyRefs}
              studio="COMPANY" />
          </DetailRow>
        {/if}
      </dl>
    </SideBlock>
  {/if}
{/snippet}

{#snippet talk()}
  <div class="grid gap-x-10 gap-y-9 lg:grid-cols-2 [&>*]:min-w-0">
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <DiscussionPreview
        targetType="MEDIA"
        targetId={detail.commentTargetId}
        title={detail.title}
        canParticipate={!!entry}
        {finished} />
    {/if}
    {#if entry && !upcoming}
      <ReviewsSection
        targetType="MEDIA"
        targetId={entry.mediaItem.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

{#snippet saga()}
  {#key detail.sourceId}
    <SagaSection
      type={detail.type}
      sourceId={detail.sourceId}
      entryStatus={entry?.status ?? null} />
  {/key}
{/snippet}

{#snippet cast()}
  {#if extras}<CastSection cast={extras.cast} source="tmdb" />{/if}
{/snippet}

{#snippet similar()}
  {#if extras}
    <RelatedCarousel
      title={m.media_similar_titles()}
      items={extras.similar.map((s) => ({
        key: `${s.source}:${s.sourceId}`,
        href: workPath({ domain: "MEDIA", type: s.type, sourceId: s.sourceId }),
        cover: s.coverUrl,
        title: s.title,
        kind: s.type,
        year: s.year,
        adult: s.isAdult,
      }))} />
  {/if}
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if progress}
    <div class="mt-8">
      <WorkProgress
        {...progress}
        friends={progress.share === null
          ? []
          : friendsOnBar("MEDIA", friendsQuery.data)} />
    </div>
  {/if}

  <!-- On a phone, one column: what the page is opened for comes first. -->
  {#if layout.oneColumn}
    <div class="mt-9 flex flex-col gap-10">
      {@render synopsis()}
      {@render episodeList()}
      {@render myRating()}
      {@render whereToWatch()}
      {@render friends()}
      {@render tracking()}
      {@render talk()}
      {@render saga()}
      {@render cast()}
      {@render similar()}
      {@render details()}
    </div>
  {:else}
    <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {#if isMovie}
          {@render saga()}
          {@render cast()}
          {@render talk()}
        {:else}
          {@render episodeList()}
        {/if}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">
        {@render synopsis()}
        {@render myRating()}
        {@render whereToWatch()}
        {@render friends()}
        {@render tracking()}
        {@render details()}
      </aside>
    </div>
    <div class="mt-12 flex flex-col gap-11">
      {#if !isMovie}
        {@render talk()}
        {@render saga()}
        {@render cast()}
      {/if}
      {@render similar()}
    </div>
  {/if}

  <footer class="text-dim mt-12 flex flex-col gap-1.5 text-xs">
    <p class="flex items-center gap-1.5">
      <ProviderMark brand="tmdb" decorative class="h-3 w-3 shrink-0" />
      {m.datasource_tmdb_notice()}
    </p>
    {#if hasProviders && extras}
      <p>
        {m.media_watch_attribution({
          region: formatRegion(extras.watchProviders.region),
        })}
      </p>
    {/if}
    {#if hasOmdbRatings}
      <a
        href={OMDB_API}
        target="_blank"
        rel="noopener noreferrer"
        class="hover:text-fg w-fit transition-colors">
        {m.media_omdb_notice()}
      </a>
    {/if}
  </footer>
</div>

{#if stoppingRewatch}
  <ConfirmationModal
    title={m.media_rewatch_stop_title()}
    icon="refresh"
    message={m.media_rewatch_stop_message()}
    confirmLabel={m.media_rewatch_stop()}
    cancelLabel={m.common_cancel()}
    onConfirm={() => {
      stoppingRewatch = false;
      onPatch({ rewatching: false });
    }}
    onCancel={() => (stoppingRewatch = false)} />
{/if}
