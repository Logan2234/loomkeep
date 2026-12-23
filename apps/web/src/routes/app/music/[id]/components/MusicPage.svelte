<script lang="ts">
  import { CC_BY_SA } from "#lib/constants/external-links.js";
  import type {
    MusicDetailDto,
    MusicEntryDto,
    WikipediaSummaryDto,
  } from "#lib/api/generated/contracts.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import {
    MUSIC_OWNERSHIP_SOURCES,
    MUSIC_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    MUSIC_STATUS_DESC,
    MUSIC_STATUS_META,
    MUSIC_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
  import NoteField from "#lib/library/NoteField.svelte";
  import OwnershipField from "#lib/library/OwnershipField.svelte";
  import { getStatusCorrections } from "#lib/library/status-corrections.js";
  import { m } from "#lib/paraglide/messages.js";
  import MyRatingBadge from "#lib/reviews/MyRatingBadge.svelte";
  import MyRatingBlock from "#lib/reviews/MyRatingBlock.svelte";
  import ReviewsSection from "#lib/reviews/ReviewsSection.svelte";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import FriendsRatingChip from "#lib/social/FriendsRatingChip.svelte";
  import { createWorkFriends } from "#lib/social/work-friends-query.svelte.js";
  import ClampedText from "#lib/ui/ClampedText.svelte";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRuntime,
    joinMeta,
    MONTH_YEAR_OPTIONS,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { releaseDigestOff } from "#lib/work/release-alerts.js";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import ServiceBlock from "#lib/work/stage/ServiceBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import { trackingFacts } from "#lib/work/stage/tracking-facts.js";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkProgress from "#lib/work/stage/WorkProgress.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import { workPath } from "@loomkeep/shared/rules";
  import type { ComponentProps, Snippet } from "svelte";
  import { albumProgress } from "./album-progress";
  import ListensBlock from "./ListensBlock.svelte";
  import TrackList from "./TrackList.svelte";

  // An album's page in the V2. The route keeps the queries and the mutations;
  // this lays them out.
  type Patch = Partial<
    Pick<
      MusicEntryDto,
      "status" | "favorite" | "notes" | "ownershipStatus" | "ownershipSource"
    >
  > &
    Record<string, unknown>;
  type Tracks = ComponentProps<typeof TrackList>;

  let {
    detail,
    entry,
    saving,
    reviewMeta,
    listenLinks,
    wikipedia,
    extraCoverImages,
    creditsByRecording,
    isStarred,
    scanned,
    discography,
    onToggleStar,
    onAdd,
    onPatch,
    onRemove,
    onRelisten,
    onRemoveRelisten,
    onRemoveFirstListen,
    onToggleAlerts,
    onShare,
    onEnlarge,
  }: {
    detail: MusicDetailDto;
    /** Its listens as they will be once the removals pending are done. */
    entry: MusicEntryDto | null;
    saving: boolean;
    reviewMeta: string;
    listenLinks: ComponentProps<typeof ServiceBlock>["links"];
    wikipedia: WikipediaSummaryDto | null;
    extraCoverImages: { url: string; type: string }[];
    creditsByRecording: Tracks["creditsByRecording"];
    isStarred: (recordingId: string) => boolean;
    /** The disc just scanned, still to be added as owned. */
    scanned: { format: string | null; onAdd: () => void } | null;
    discography: Snippet;
    onToggleStar: Tracks["onToggleStar"];
    onAdd: () => void;
    onPatch: (changes: Patch) => void;
    onRemove: () => void;
    onRelisten: () => void;
    onRemoveRelisten: (id: string) => void;
    onRemoveFirstListen: () => void;
    onToggleAlerts: () => void;
    onShare: () => void;
    onEnlarge: (url: string | null) => void;
  } = $props();

  const now = new Date();
  const digestOff = $derived(releaseDigestOff());
  const upcoming = $derived(detail.upcoming);
  const listened = $derived(entry?.status === "LISTENED");

  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "MUSIC",
          id: detail.commentTargetId,
          revision: entry?.status ?? "",
        }
      : null,
  );

  const progress = $derived(albumProgress(detail, entry, now));
  const length = $derived(
    detail.totalDurationMs === null
      ? null
      : formatRuntime(Math.round(detail.totalDurationMs / 60_000)),
  );
  const starredCount = $derived(
    entry
      ? detail.tracks.filter((t) => t.recordingId && isStarred(t.recordingId))
          .length
      : 0,
  );

  const primary = $derived.by((): WorkAction => {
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
    return listened
      ? {
          label: m.work_listened_again(),
          icon: "refresh",
          quiet: true,
          onSelect: onRelisten,
        }
      : {
          label: m.music_mark_listened(),
          icon: "check",
          onSelect: () => onPatch({ status: "LISTENED" }),
        };
  });

  const statusActions = $derived(
    !entry || upcoming
      ? []
      : getStatusCorrections(MUSIC_STATUS_ORDER, entry.status).map(
          (status): WorkAction => ({
            label: MUSIC_STATUS_META[status].label,
            icon: STATUS_LOOKS.MUSIC[status].icon,
            hint: MUSIC_STATUS_DESC[status],
            onSelect: () => onPatch({ status }),
          }),
        ),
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

  // Beyond the year the header gives, when the source knows more.
  const released = $derived(
    detail.releaseDate && detail.releaseDatePrecision === "day"
      ? formatDate(detail.releaseDate, DATE_MEDIUM_OPTIONS)
      : detail.releaseDate && detail.releaseDatePrecision === "month"
        ? formatDate(detail.releaseDate, MONTH_YEAR_OPTIONS)
        : null,
  );
  const trackCount = $derived(detail.trackCount ?? detail.tracks.length);
  const mine = $derived(new Set<string>(auth.user?.listenServices ?? []));
</script>

<WorkStage
  title={detail.title}
  backdropUrl={null}
  coverUrl={detail.coverUrl || null}
  square
  done={listened}
  backHref="/app/music"
  backLabel={m.common_Music()}
  summary={joinMeta(
    entry && !upcoming ? MUSIC_STATUS_META[entry.status].label : null,
    entry && progress ? progress.title : null,
  )}
  onEnlargeCover={() => onEnlarge(detail.coverUrl)}>
  {#snippet pills()}
    {#if upcoming}
      <span class="stage-pill">
        <Icon name="calendar" class="h-4 w-4" />{m.media_upcoming()}
      </span>
    {:else if entry}
      <StatusPill
        domain="MUSIC"
        status={entry.status}
        label={MUSIC_STATUS_META[entry.status].label}
        hint={MUSIC_STATUS_DESC[entry.status]}
        actions={statusActions} />
    {/if}
    <span class="stage-pill">
      {detail.albumType ? albumTypeLabel(detail.albumType) : m.music_album()}
    </span>
  {/snippet}

  {#if detail.artists.length > 0}
    <p class="text-soft mt-2.5">
      {#if detail.artistRefs.length > 0}
        <CreatorNames refs={detail.artistRefs} />
      {:else}
        {detail.artists.join(", ")}
      {/if}
    </p>
  {/if}
  <p class="mt-1">
    {joinMeta(
      detail.year,
      detail.genres.slice(0, 3).join(", "),
      [
        trackCount > 0 &&
          (trackCount === 1
            ? m.music_track_count_one()
            : m.music_track_count_many({ count: trackCount })),
        length,
      ]
        .filter(Boolean)
        .join(", "),
    )}
  </p>
  {#if detail.disambiguation}
    <p class="text-dim mt-1 text-sm">{detail.disambiguation}</p>
  {/if}
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry && !upcoming}
      <MyRatingBadge
        targetType="MUSIC"
        targetId={entry.album.id}
        workTitle={detail.title}
        workMeta={reviewMeta}
        workImageUrl={detail.coverUrl} />
    {/if}
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <FriendsRatingChip targetType="MUSIC" targetId={detail.commentTargetId} />
    {/if}
  </div>

  {#snippet actions({ bar })}
    <WorkActions
      {bar}
      {primary}
      listTarget={{
        type: "MUSIC",
        id: entry?.album.id ?? detail.commentTargetId,
        href: workPath({ domain: "MUSIC", sourceId: detail.sourceId }),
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
            targetType="MUSIC"
            targetId={detail.commentTargetId}
            title={detail.title}
            canParticipate={!!entry}
            stage />
        {/if}
      {/snippet}
    </WorkActions>
  {/snippet}
</WorkStage>

{#snippet tracks()}
  {#if detail.tracks.length > 0}
    <SideBlock
      title={m.music_tracks()}
      note={[
        length,
        starredCount > 0 &&
          (starredCount === 1
            ? m.music_starred_one()
            : m.music_starred_many({ count: starredCount })),
      ]
        .filter(Boolean)
        .join(", ")}>
      <TrackList
        tracks={detail.tracks}
        {creditsByRecording}
        isStarred={entry ? isStarred : undefined}
        {onToggleStar} />
    </SideBlock>
  {/if}
{/snippet}

{#snippet about()}
  {#if wikipedia}
    <SideBlock title={m.work_about()}>
      <div lang={wikipedia.lang}>
        <ClampedText
          text={wikipedia.text}
          lines={layout.compact ? 3 : 6}
          class="text-soft max-w-prose" />
      </div>
      <p class="text-dim mt-2 text-xs">
        <a
          href={wikipedia.url}
          target="_blank"
          rel="noopener noreferrer"
          class="hover:text-fg underline underline-offset-4 transition-colors">
          {m.music_wikipedia_article()} ↗
        </a>,
        <a
          href={CC_BY_SA.url}
          target="_blank"
          rel="noopener noreferrer license"
          class="hover:text-fg underline underline-offset-4 transition-colors">
          {CC_BY_SA.name} ↗
        </a>
      </p>
    </SideBlock>
  {/if}
{/snippet}

{#snippet artwork()}
  {#if extraCoverImages.length > 0}
    <SideBlock title={m.music_artwork()}>
      <div class="flex flex-wrap gap-3">
        {#each extraCoverImages as image (image.url)}
          <button
            type="button"
            class="group isolate w-24 shrink-0"
            aria-label={m.music_enlarge_artwork({ type: image.type })}
            onclick={() => onEnlarge(image.url)}>
            <CoverFrame src={image.url}>
              <Poster
                src={image.url}
                title={`${detail.title} — ${image.type}`}
                alt=""
                square />
            </CoverFrame>
          </button>
        {/each}
      </div>
    </SideBlock>
  {/if}
{/snippet}

{#snippet myRating()}
  {#if entry && !upcoming}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="MUSIC"
        targetId={entry.album.id}
        workTitle={detail.title}
        workMeta={reviewMeta}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
{/snippet}

{#snippet whereToListen()}
  {#if listenLinks.length > 0}
    <ServiceBlock
      title={m.music_listen()}
      links={listenLinks.map((link) => ({
        ...link,
        note: mine.has(link.service) ? m.music_your_service() : null,
      }))}
      shown={Math.max(
        1,
        listenLinks.filter((link) => mine.has(link.service)).length || 3,
      )} />
  {/if}
{/snippet}

{#snippet listens()}
  {#if entry}
    <ListensBlock {entry} {saving} {onRemoveRelisten} {onRemoveFirstListen} />
  {/if}
{/snippet}

{#snippet friends()}
  {#if detail.commentTargetId}
    <FriendsBlock
      domain="MUSIC"
      targetType="MUSIC"
      targetId={detail.commentTargetId}
      data={friendsQuery.data} />
  {/if}
{/snippet}

{#snippet tracking()}
  {#if entry}
    <TrackingBlock
      facts={trackingFacts(entry, MUSIC_OWNERSHIP_STATUS_OPTIONS)}
      note={entry.notes}>
      <OwnershipField
        status={entry.ownershipStatus}
        source={entry.ownershipSource}
        statusOptions={MUSIC_OWNERSHIP_STATUS_OPTIONS}
        sourceOptionsByStatus={MUSIC_OWNERSHIP_SOURCES}
        loan={entry}
        onLoanChange={onPatch}
        onChange={(status, ownershipSource) =>
          onPatch({
            ownershipStatus: status as MusicEntryDto["ownershipStatus"],
            ownershipSource,
          })} />
      <NoteField
        value={entry.notes}
        placeholder={m.music_note_placeholder()}
        onChange={(notes) => onPatch({ notes })} />
    </TrackingBlock>
  {/if}
{/snippet}

{#snippet details()}
  {#if detail.artistRefs.length + detail.externalLinks.length > 0 || released || detail.label || detail.catalogNumber}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if detail.artistRefs.length > 0}
          <DetailRow label={m.music_artist()}>
            <CreatorNames refs={detail.artistRefs} />
          </DetailRow>
        {/if}
        {#if released}
          <DetailRow label={m.music_release()}>{released}</DetailRow>
        {/if}
        {#if detail.label}
          <DetailRow label={m.music_label()}>{detail.label}</DetailRow>
        {/if}
        {#if detail.catalogNumber}
          <DetailRow label={m.music_catalog_short()}>
            {detail.catalogNumber}
          </DetailRow>
        {/if}
        {#if detail.externalLinks.length > 0}
          <DetailRow label={m.common_links()}>
            <ul>
              {#each detail.externalLinks as link (link.url)}
                <li>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="decoration-dim/50 hover:text-accent underline underline-offset-4 transition-colors hover:decoration-current">
                    {link.label} ↗
                  </a>
                </li>
              {/each}
            </ul>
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
        targetType="MUSIC"
        targetId={detail.commentTargetId}
        title={detail.title}
        canParticipate={!!entry}
        finished={listened} />
    {/if}
    {#if entry && !upcoming}
      <ReviewsSection
        targetType="MUSIC"
        targetId={entry.album.id}
        workTitle={detail.title}
        workMeta={reviewMeta}
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if scanned}
    <div
      class="bg-surface mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl py-4 pr-4 pl-5"
      role="region"
      aria-label={m.music_scanned_title()}>
      <div>
        <p class="font-semibold">{m.music_scanned_title()}</p>
        <p class="text-soft text-sm">
          {scanned.format
            ? m.music_scanned_detail({ format: scanned.format })
            : m.music_scanned_detail_plain()}
        </p>
      </div>
      <button
        type="button"
        class="btn btn-primary"
        disabled={saving}
        onclick={scanned.onAdd}>
        {m.music_scanned_add()}
      </button>
    </div>
  {/if}
  {#if progress}
    <div class="mt-8"><WorkProgress {...progress} /></div>
  {/if}
  {#if entry && upcoming}
    <p class="text-dim mt-2 text-sm">
      {entry.releaseAlertsEnabled && detail.releaseDatePrecision === "year"
        ? m.game_release_reminder_vague_hint()
        : m.music_upcoming_tracking_hint()}
    </p>
  {/if}

  <!-- On a phone, one column: what the page is opened for comes first. -->
  {#if layout.compact}
    <div class="mt-9 flex flex-col gap-10">
      {@render tracks()}
      {@render myRating()}
      {@render whereToListen()}
      {@render listens()}
      {@render friends()}
      {@render tracking()}
      {@render about()}
      {@render talk()}
      {@render discography()}
      {@render artwork()}
      {@render details()}
    </div>
  {:else}
    <div class="mt-10 grid grid-cols-[minmax(0,1fr)_18.5rem] gap-x-12">
      <div class="flex min-w-0 flex-col gap-11">
        {@render tracks()}
        {@render about()}
        {@render artwork()}
        {@render talk()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">
        {@render myRating()}
        {@render whereToListen()}
        {@render listens()}
        {@render friends()}
        {@render tracking()}
        {@render details()}
      </aside>
    </div>
    <div class="mt-12 flex flex-col gap-11">{@render discography()}</div>
  {/if}
</div>
