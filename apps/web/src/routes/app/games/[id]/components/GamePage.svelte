<script lang="ts">
  import { genreLabel } from "#lib/work/genre-label.js";
  import type {
    GameDetailDto,
    GameEntryDto,
    GameSagaDto,
    GameSessionSummaryDto,
  } from "#lib/api/generated/contracts.js";
  import { getGameSessions } from "#lib/api/games.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import { IGDB_API } from "#lib/constants/external-links.js";
  import {
    GAME_OWNERSHIP_SOURCES,
    GAME_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    GAME_STATUS_DESC,
    GAME_STATUS_META,
    GAME_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
  import { GAME_SESSIONS } from "#lib/games/game-sessions.js";
  import GameLanguagePill from "#lib/games/GameLanguagePill.svelte";
  import { cycleAwareStatusCorrections } from "#lib/library/status-corrections.js";
  import { m } from "#lib/paraglide/messages.js";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import ReviewsSection from "#lib/reviews/ReviewsSection.svelte";
  import { createSessionTimer } from "#lib/sessions/session-timer.svelte.js";
  import type { SessionFigure } from "#lib/sessions/stage/session-figures.js";
  import SessionsBlock from "#lib/sessions/stage/SessionsBlock.svelte";
  import TimerButton from "#lib/sessions/stage/TimerButton.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import { createWorkFriends } from "#lib/social/work-friends-query.svelte.js";
  import { toCarouselItems } from "#lib/ui/carousel.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import {
    DATETIME_NUMERIC_OPTIONS,
    formatDate,
    formatRuntime,
    joinMeta,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import ExternalRatingChips from "#lib/work/ExternalRatingChips.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import RelatedCarousel from "#lib/work/RelatedCarousel.svelte";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import ServiceBlock from "#lib/work/stage/ServiceBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import IdleLine from "#lib/work/stage/IdleLine.svelte";
  import { idleLabel } from "#lib/library/pausing.js";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import LoanRow from "#lib/work/stage/LoanRow.svelte";
  import OwnershipRow from "#lib/work/stage/OwnershipRow.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import { friendsOnBar, gameScale } from "#lib/work/stage/work-progress.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkProgress from "#lib/work/stage/WorkProgress.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import type { GameStore } from "@loomkeep/shared/contracts";
  import {
    canPause,
    isVagueGameRelease,
    workPath,
  } from "@loomkeep/shared/rules";
  import type { QueryKey } from "@tanstack/svelte-query";
  import { slide } from "svelte/transition";
  import { gameProgress } from "./game-progress";
  import GameAddonsSection from "./GameAddonsSection.svelte";
  import GameFranchiseCarousel from "./GameFranchiseCarousel.svelte";
  import GamePlatformRow from "./GamePlatformRow.svelte";
  import GameSagaSection from "./GameSagaSection.svelte";
  import GameVersionsSection from "./GameVersionsSection.svelte";

  // A game's page. The route keeps the queries and the mutations;
  // this lays them out.
  type Patch = Partial<
    Pick<
      GameEntryDto,
      | "status"
      | "favorite"
      | "notes"
      | "platform"
      | "ownershipStatus"
      | "ownershipSource"
    >
  > &
    Record<string, unknown>;

  let {
    detail,
    detailKey,
    entry,
    saga,
    sagaKey,
    shownIds,
    saving,
    onAdd,
    onPatch,
    onRemove,
    onToggleAlerts,
    onShare,
    onTrailer,
    onEnlargeCover,
  }: {
    detail: GameDetailDto;
    detailKey: QueryKey;
    entry: GameEntryDto | null;
    saga: GameSagaDto | null;
    sagaKey: QueryKey;
    /** Games the page already shows in a block of their own. */
    shownIds: Set<string>;
    saving: boolean;
    onAdd: () => void;
    onPatch: (changes: Patch) => void;
    onRemove: () => void;
    onToggleAlerts: () => void;
    onShare: () => void;
    onTrailer?: () => void;
    onEnlargeCover: () => void;
  } = $props();

  const PLATFORMS_SHOWN = 4;
  const reduced = prefersReducedMotion();
  const now = new Date();
  const digestOff = $derived(releaseDigestOff());
  const upcoming = $derived(detail.upcoming);

  let storyOpen = $state(false);
  let sessions = $state<{ add(): void; finish(seconds: number): void }>();

  const sessionsQuery = createApiQuery(() => ({
    key: keys.games.sessions(entry?.id ?? "", 1),
    fetch: () => getGameSessions(entry!.id, 1),
    enabled: !!entry && !upcoming,
  }));
  const timer = createSessionTimer(() => ({
    domain: "GAMES",
    entryId: entry?.id,
    onFinish: (seconds) => sessions?.finish(seconds),
  }));
  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "GAME",
          id: detail.commentTargetId,
          revision: `${entry?.status}:${entry?.playtimeMinutes}`,
        }
      : null,
  );

  const progress = $derived(
    gameProgress(
      detail,
      entry,
      entry?.status === "PLAYING"
        ? (sessionsQuery.data?.estimatedCompletionDate ?? null)
        : null,
      now,
      sessionsQuery.data?.weekMinutes,
    ),
  );
  const scale = $derived(
    upcoming || entry?.status === "ONGOING"
      ? null
      : gameScale(detail.timeToBeat),
  );
  const idle = $derived(entry && !upcoming ? idleLabel("GAMES", entry) : null);
  const finished = $derived(entry?.status === "COMPLETED");

  const primary = $derived.by((): WorkAction | null => {
    if (!entry) {
      return { label: m.library_add(), icon: "plus", onSelect: onAdd };
    }
    if (upcoming) {
      const on = entry.releaseAlertsEnabled;
      return {
        label: on ? m.work_alerts_on() : m.work_notify_me(),
        icon: "bell",
        quiet: on,
        pressed: on,
        disabled: digestOff,
        hint: digestOff ? m.release_alerts_channels_off() : undefined,
        onSelect: onToggleAlerts,
      };
    }
    if (timer.state === "here") {
      return {
        label: m.common_finish(),
        icon: "check",
        disabled: timer.busy,
        onSelect: timer.finish,
      };
    }
    if (entry.status === "PAUSED") {
      return {
        label: m.media_resume(),
        icon: "play",
        onSelect: () => onPatch({ status: "PLAYING" }),
      };
    }
    return finished
      ? {
          label: m.work_play_again(),
          icon: "refresh",
          quiet: true,
          onSelect: () => sessions?.add(),
        }
      : {
          label: m.game_session_add_short(),
          icon: "plus",
          onSelect: () => sessions?.add(),
        };
  });

  const statusActions = $derived(
    !entry || upcoming
      ? []
      : cycleAwareStatusCorrections(
          GAME_STATUS_ORDER,
          entry.status,
          "BACKLOG",
          entry.playthroughs,
        )
          .filter((status) => status !== "PAUSED" || canPause(entry.status))
          .map((status): WorkAction => ({
            label: GAME_STATUS_META[status].label,
            icon: STATUS_LOOKS.GAMES[status].icon,
            hint: GAME_STATUS_DESC[status],
            onSelect: () => onPatch({ status }),
          })),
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

  const platforms = $derived(
    detail.platforms.length > PLATFORMS_SHOWN + 1
      ? m.game_platforms_more({
          list: detail.platforms.slice(0, PLATFORMS_SHOWN).join(", "),
          count: detail.platforms.length - PLATFORMS_SHOWN,
        })
      : detail.platforms.join(", "),
  );

  function figures(summary: GameSessionSummaryDto): SessionFigure[] {
    const active = summary.activePlaythrough;
    const steam = entry?.steamPlaytimeMinutes ?? null;
    return [
      ...(active
        ? [
            {
              value: formatRuntime(active.trackedMinutes),
              label: m.session_figure_current_game(),
            },
          ]
        : []),
      ...(active?.trackedMinutes === summary.totalTrackedMinutes
        ? []
        : [
            {
              value: formatRuntime(summary.totalTrackedMinutes),
              label: m.session_figure_total(),
            },
          ]),
      {
        value: String(summary.totalSessions),
        label:
          summary.totalSessions === 1
            ? m.session_figure_sessions_one()
            : m.session_figure_sessions_many(),
      },
      {
        value: formatRuntime(summary.weekMinutes),
        label: m.session_figure_week(),
      },
      ...(steam === null
        ? []
        : [
            {
              value: formatRuntime(steam),
              label: m.session_figure_steam(),
              hint: [
                m.game_session_steam_explainer(),
                entry?.steamSyncedAt &&
                  m.game_session_steam_synced({
                    date: formatDate(
                      entry.steamSyncedAt,
                      DATETIME_NUMERIC_OPTIONS,
                    ),
                  }),
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ]),
    ];
  }

  // The shops Loomkeep links to, by the name "My tracking" gives them.
  const STORE_OF_SOURCE: Record<string, GameStore> = {
    Steam: "STEAM",
    "Epic Games Store": "EPIC",
    GOG: "GOG",
    "PlayStation Store": "PLAYSTATION",
    "Xbox Store": "XBOX",
    "Nintendo eShop": "NINTENDO",
  };
  const boughtAt = $derived(
    entry?.ownershipSource ? STORE_OF_SOURCE[entry.ownershipSource] : undefined,
  );
</script>

<WorkStage
  title={detail.title}
  backdropUrl={detail.backdropUrl || null}
  coverUrl={detail.coverUrl || null}
  done={finished}
  backHref="/app/games"
  backLabel={m.common_Games()}
  summary={joinMeta(
    entry && !upcoming ? GAME_STATUS_META[entry.status].label : null,
    entry && progress ? progress.title : null,
  )}
  {onEnlargeCover}>
  {#snippet pills()}
    {#if upcoming}
      <span class="stage-pill">
        <Icon name="calendar" class="h-4 w-4" />{m.media_upcoming()}
      </span>
    {:else if entry}
      <StatusPill
        domain="GAMES"
        status={entry.status}
        label={GAME_STATUS_META[entry.status].label}
        hint={GAME_STATUS_DESC[entry.status]}
        actions={statusActions} />
    {/if}
    <span class="stage-pill">{m.game_type()}</span>
    {#if entry?.platform}
      <span class="stage-pill max-w-full">
        <span class="truncate">{entry.platform}</span>
      </span>
    {/if}
    {#if detail.isAdult}
      <span class="stage-pill text-[#ff8b9d]">18+</span>
    {/if}
    {#each detail.ageRatingImageUrls as url (url)}
      <img src={url} alt={m.game_age_rating()} class="h-8 rounded-md" />
    {/each}
  {/snippet}

  {#if platforms}
    <p class="text-soft mt-2.5" title={detail.platforms.join(", ")}>
      {platforms}
    </p>
  {/if}
  <p class="mt-1">
    {joinMeta(
      detail.year,
      detail.genres.slice(0, 3).map(genreLabel).join(", "),
    )}
  </p>
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry && !upcoming}
      <MyRatingBadge
        targetType="GAME"
        targetId={entry.game.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
    <ExternalRatingChips ratings={detail.ratings} />
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <FriendsRatingChip targetType="GAME" targetId={detail.commentTargetId} />
    {/if}
  </div>

  {#snippet actions({ bar })}
    <WorkActions
      {bar}
      {primary}
      listTarget={{
        type: "GAME",
        id: entry?.game.id ?? detail.commentTargetId,
        href: workPath({ domain: "GAMES", sourceId: detail.sourceId }),
      }}
      favorite={entry?.favorite}
      {saving}
      onToggleFavorite={() => onPatch({ favorite: !entry?.favorite })}
      {onTrailer}
      {onShare}
      {menu}>
      {#snippet secondary({ bar })}
        {#if entry && !upcoming && !bar}<TimerButton {timer} />{/if}
      {/snippet}
      {#snippet discussion()}
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <CommentsPanel
            targetType="GAME"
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

{#snippet sessionList()}
  {#if entry && !upcoming}
    {#key entry.id}
      <SessionsBlock
        bind:this={sessions}
        domain={GAME_SESSIONS}
        {entry}
        title={detail.title}
        cycles={entry.playthroughs}
        {detailKey}
        {figures} />
    {/key}
  {/if}
{/snippet}

{#snippet synopsis()}
  {#if detail.overview || detail.storyline}
    <SideBlock title={m.media_synopsis()}>
      {#if detail.overview}
        <ClampedText
          text={detail.overview}
          lines={layout.compact ? 3 : 8}
          class="text-soft max-w-prose whitespace-pre-line" />
      {/if}
      {#if detail.storyline}
        <button
          type="button"
          class="link-accent mt-2.5 inline-flex items-center gap-1.5"
          aria-expanded={storyOpen}
          onclick={() => (storyOpen = !storyOpen)}>
          {m.game_story()}
          <Icon
            name="chevron-down"
            class="h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none {storyOpen
              ? 'rotate-180'
              : ''}" />
        </button>
        {#if storyOpen}
          <p
            transition:slide={{ duration: reduced ? 0 : 200 }}
            class="text-soft max-w-prose pt-2 whitespace-pre-line">
            {detail.storyline}
          </p>
        {/if}
      {/if}
    </SideBlock>
  {/if}
{/snippet}

{#snippet addons()}
  {#if !upcoming}
    <GameAddonsSection addons={detail.addons} entryId={entry?.id ?? null} />
  {/if}
{/snippet}

{#snippet myRating()}
  {#if entry && !upcoming}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="GAME"
        targetId={entry.game.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
{/snippet}

{#snippet whereToPlay()}
  {#if detail.stores.length > 0 || detail.website}
    <ServiceBlock
      title={m.game_where_to_play()}
      links={detail.stores.map(({ store, url }) => ({
        service: store,
        url,
        note: store === boughtAt ? m.work_bought_here() : null,
      }))}>
      {#if detail.website}
        <a
          href={detail.website}
          target="_blank"
          rel="noopener noreferrer"
          class="link-accent mt-3 block w-fit">
          {m.media_official_site()}
        </a>
      {/if}
    </ServiceBlock>
  {/if}
{/snippet}

{#snippet friends()}
  {#if detail.commentTargetId}
    <FriendsBlock domain="GAMES" data={friendsQuery.data} />
  {/if}
{/snippet}

{#snippet tracking()}
  {#if entry && !upcoming}
    {#key entry.id}
      <TrackingBlock
        note={entry.notes}
        placeholder={m.game_note_placeholder()}
        onNoteChange={(notes) => onPatch({ notes })}>
        {#snippet rows()}
          <OwnershipRow
            status={entry.ownershipStatus}
            source={entry.ownershipSource}
            options={GAME_OWNERSHIP_STATUS_OPTIONS}
            sourcesByStatus={GAME_OWNERSHIP_SOURCES}
            onChange={(status, ownershipSource) =>
              onPatch({
                ownershipStatus: status as GameEntryDto["ownershipStatus"],
                ownershipSource,
              })} />
          <LoanRow
            status={entry.ownershipStatus}
            loan={entry}
            onChange={onPatch} />
          {#if detail.platforms.length > 0}
            <GamePlatformRow
              platform={entry.platform}
              platforms={detail.platforms}
              onChange={(platform) => onPatch({ platform })} />
          {/if}
        {/snippet}
      </TrackingBlock>
    {/key}
  {/if}
{/snippet}

{#snippet details()}
  {@const facts = [
    { label: m.game_play_modes_short(), values: detail.gameModes },
    { label: m.game_view(), values: detail.playerPerspectives },
    { label: m.game_multiplayer(), values: detail.multiplayerModes },
    {
      label: m.game_platforms_row(),
      values:
        detail.platforms.length > PLATFORMS_SHOWN + 1 ? detail.platforms : [],
    },
  ].filter((fact) => fact.values.length > 0)}
  {#if detail.developerRefs.length + detail.publisherRefs.length + facts.length + detail.languages.length > 0}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if detail.developerRefs.length > 0}
          <DetailRow label={m.media_developer()}>
            <CreatorNames refs={detail.developerRefs} studio="COMPANY" />
          </DetailRow>
        {/if}
        {#if detail.publisherRefs.length > 0}
          <DetailRow label={m.media_publisher()}>
            <CreatorNames refs={detail.publisherRefs} studio="COMPANY" />
          </DetailRow>
        {/if}
        {#each facts as fact (fact.label)}
          <DetailRow label={fact.label}>{fact.values.join(", ")}</DetailRow>
        {/each}
        {#if detail.languages.length > 0}
          <DetailRow label={m.game_languages_title()}>
            <GameLanguagePill languages={detail.languages} />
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
        targetType="GAME"
        targetId={detail.commentTargetId}
        title={detail.title}
        canParticipate={!!entry}
        {finished} />
    {/if}
    {#if entry && !upcoming}
      <ReviewsSection
        targetType="GAME"
        targetId={entry.game.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

{#snippet around()}
  <GameVersionsSection versions={detail.otherVersions} />
  {#if saga}
    <GameSagaSection
      {saga}
      {sagaKey}
      sourceId={detail.sourceId}
      entryStatus={entry?.status ?? null} />
  {/if}
  {#key detail.sourceId}
    <GameFranchiseCarousel
      title={detail.title}
      franchises={detail.franchises}
      hiddenIds={shownIds} />
  {/key}
  <RelatedCarousel
    title={m.media_similar_titles()}
    items={toCarouselItems(detail.similarGames, "GAMES")} />
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if progress}
    <div class="mt-8">
      <WorkProgress
        {...progress}
        marks={scale?.marks}
        marksHint={detail.timeToBeat
          ? m.game_time_to_beat_source({
              count: detail.timeToBeat.submissions,
            })
          : undefined}
        friends={progress.share === null
          ? []
          : friendsOnBar("GAMES", friendsQuery.data, scale?.fullMinutes)}>
        {#snippet extra()}
          {#if idle}
            <IdleLine
              text={idle}
              disabled={saving}
              onPause={() => onPatch({ status: "PAUSED" })} />
          {/if}
        {/snippet}
      </WorkProgress>
    </div>
  {/if}
  {#if entry && upcoming}
    <p class="text-dim mt-2 text-sm">
      {entry.releaseAlertsEnabled &&
      isVagueGameRelease(detail.releaseDatePrecision)
        ? m.game_release_reminder_vague_hint()
        : m.game_upcoming_tracking_hint()}
    </p>
  {/if}

  <!-- On a phone, one column: what the page is opened for comes first. -->
  {#if layout.oneColumn}
    <div class="mt-9 flex flex-col gap-10">
      {@render synopsis()}
      {@render sessionList()}
      {@render addons()}
      {@render myRating()}
      {@render whereToPlay()}
      {@render friends()}
      {@render tracking()}
      {@render talk()}
      {@render around()}
      {@render details()}
    </div>
  {:else}
    <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {@render sessionList()}
        {@render synopsis()}
        {@render addons()}
        {@render talk()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">
        {@render myRating()}
        {@render whereToPlay()}
        {@render friends()}
        {@render tracking()}
        {@render details()}
      </aside>
    </div>
    <div class="mt-12 flex flex-col gap-11">
      {@render around()}
    </div>
  {/if}

  <!-- Attribution required by the IGDB API/Data Commercial Usage Addendum:
       a linked mention on every page using IGDB Services. -->
  <footer class="mt-12">
    <a
      href={IGDB_API}
      target="_blank"
      rel="noopener noreferrer"
      class="text-dim hover:text-fg flex w-fit items-center gap-1.5 text-xs transition-colors">
      <ProviderMark brand="igdb" decorative class="h-3 w-3 shrink-0" />
      {m.datasource_igdb_notice()}
    </a>
  </footer>
</div>
