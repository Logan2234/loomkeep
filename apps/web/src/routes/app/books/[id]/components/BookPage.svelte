<script lang="ts">
  import { canPause, workPath } from "@loomkeep/shared/rules";
  import type {
    BookDetailDto,
    BookEntryDto,
    BookSagaDto,
    BookSessionSummaryDto,
  } from "#lib/api/generated/contracts.js";
  import { getBookSessions } from "#lib/api/books.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { BOOK_SESSIONS } from "#lib/books/book-sessions.js";
  import CommentsPanel from "#lib/comments/CommentsPanel.svelte";
  import DiscussionPreview from "#lib/comments/DiscussionPreview.svelte";
  import {
    BOOK_OWNERSHIP_SOURCES,
    BOOK_OWNERSHIP_STATUS_OPTIONS,
  } from "#lib/constants/ownership-sources.js";
  import {
    BOOK_STATUS_DESC,
    BOOK_STATUS_META,
    BOOK_STATUS_ORDER,
  } from "#lib/constants/status-labels.js";
  import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
  import CreatorNames from "#lib/creators/CreatorNames.svelte";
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
  import Combobox from "#lib/ui/Combobox.svelte";
  import { formatNumber, formatRuntime, joinMeta } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ExternalRatingChips from "#lib/work/ExternalRatingChips.svelte";
  import RelatedCarousel from "#lib/work/RelatedCarousel.svelte";
  import DetailRow from "#lib/work/stage/DetailRow.svelte";
  import FriendsBlock from "#lib/work/stage/FriendsBlock.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import IdleLine from "#lib/work/stage/IdleLine.svelte";
  import { idleLabel } from "#lib/library/pausing.js";
  import StatusPill from "#lib/work/stage/StatusPill.svelte";
  import LoanRow from "#lib/work/stage/LoanRow.svelte";
  import OwnershipRow from "#lib/work/stage/OwnershipRow.svelte";
  import TrackingBlock from "#lib/work/stage/TrackingBlock.svelte";
  import type { WorkAction } from "#lib/work/stage/work-action.js";
  import { friendsOnBar } from "#lib/work/stage/work-progress.js";
  import WorkActions from "#lib/work/stage/WorkActions.svelte";
  import WorkProgress from "#lib/work/stage/WorkProgress.svelte";
  import WorkStage from "#lib/work/stage/WorkStage.svelte";
  import type { SelectOption } from "#lib/types/select-option.js";
  import type { QueryKey } from "@tanstack/svelte-query";
  import { bookProgress } from "./book-progress";
  import BookSagaSection from "./BookSagaSection.svelte";

  // A book's page. The route keeps the queries, the mutations and
  // the choice of an edition; this lays them out.
  type Patch = Partial<
    Pick<
      BookEntryDto,
      "status" | "favorite" | "notes" | "ownershipStatus" | "ownershipSource"
    >
  > &
    Record<string, unknown>;

  let {
    detail,
    detailKey,
    entry,
    saga,
    sagaKey,
    editions,
    saving,
    onAdd,
    onPatch,
    onRemove,
    onShare,
    onEnlargeCover,
  }: {
    detail: BookDetailDto;
    detailKey: QueryKey;
    entry: BookEntryDto | null;
    saga: BookSagaDto | null;
    sagaKey: QueryKey;
    /** The editions to choose from, by language; empty when there is one. */
    editions: {
      options: SelectOption[];
      value: string;
      loading: boolean;
      onChange: (value: string) => void;
    };
    saving: boolean;
    onAdd: () => void;
    onPatch: (changes: Patch) => void;
    onRemove: () => void;
    onShare: () => void;
    onEnlargeCover: () => void;
  } = $props();

  const now = new Date();
  let sessions = $state<{ add(): void; finish(seconds: number): void }>();

  const sessionsQuery = createApiQuery(() => ({
    key: keys.books.sessions(entry?.id ?? "", 1),
    fetch: () => getBookSessions(entry!.id, 1),
    enabled: !!entry,
  }));
  const timer = createSessionTimer(() => ({
    domain: "BOOKS",
    entryId: entry?.id,
    onFinish: (seconds) => sessions?.finish(seconds),
  }));
  const friendsQuery = createWorkFriends(() =>
    appConfig.socialEnabled && detail.commentTargetId
      ? {
          type: "BOOK",
          id: detail.commentTargetId,
          revision: `${entry?.status}:${entry?.currentPage}`,
        }
      : null,
  );

  const progress = $derived(
    bookProgress(
      entry,
      entry?.status === "READING"
        ? (sessionsQuery.data?.estimatedCompletionDate ?? null)
        : null,
      now,
    ),
  );
  const finished = $derived(entry?.status === "READ");
  // A page number means nothing without the edition's own count.
  const pageless = $derived(!!entry && !entry.referencePageCount);
  const sagaIds = $derived(new Set(saga?.members.map((x) => x.sourceId)));

  const primary = $derived.by((): WorkAction => {
    if (!entry) {
      return { label: m.library_add(), icon: "plus", onSelect: onAdd };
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
        icon: "book-open",
        onSelect: () => onPatch({ status: "READING" }),
      };
    }
    return {
      label: finished ? m.work_read_again() : m.book_session_add_short(),
      icon: finished ? "refresh" : "plus",
      quiet: finished,
      disabled: pageless,
      hint: pageless ? m.book_session_reference_missing() : undefined,
      onSelect: () => sessions?.add(),
    };
  });

  const idle = $derived(entry ? idleLabel("BOOKS", entry) : null);

  const statusActions = $derived(
    entry
      ? cycleAwareStatusCorrections(
          BOOK_STATUS_ORDER,
          entry.status,
          "TO_READ",
          entry.readings,
        )
          .filter((status) => status !== "PAUSED" || canPause(entry.status))
          .map((status): WorkAction => ({
            label: BOOK_STATUS_META[status].label,
            icon: STATUS_LOOKS.BOOKS[status].icon,
            hint: BOOK_STATUS_DESC[status],
            onSelect: () => onPatch({ status }),
          }))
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

  function figures(summary: BookSessionSummaryDto): SessionFigure[] {
    const active = summary.activeReading;
    const pace = summary.averagePagesPerDay;
    return [
      ...(active && active.trackedMinutes > 0
        ? [
            {
              value: formatRuntime(active.trackedMinutes),
              label: m.session_figure_current_book(),
            },
          ]
        : []),
      ...(summary.totalTrackedMinutes === (active?.trackedMinutes ?? 0)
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
      ...(summary.weekMinutes > 0
        ? [
            {
              value: formatRuntime(summary.weekMinutes),
              label: m.session_figure_week(),
            },
          ]
        : []),
      pace === null
        ? {
            value: "–",
            label: m.session_figure_pace(),
            hint: m.book_session_pace_pending(),
          }
        : { value: formatNumber(pace), label: m.session_figure_pace() },
    ];
  }

  const readable = $derived(!!detail.readOnlineUrl);
  const hasLinks = $derived(
    readable || !!detail.website || detail.externalLinks.length > 0,
  );
</script>

<WorkStage
  title={detail.title}
  backdropUrl={null}
  coverUrl={detail.coverUrl || null}
  done={finished}
  backHref="/app/books"
  backLabel={m.common_Books()}
  summary={joinMeta(
    entry ? BOOK_STATUS_META[entry.status].label : null,
    entry && progress ? progress.title : null,
  )}
  {onEnlargeCover}>
  {#snippet pills()}
    {#if entry}
      <StatusPill
        domain="BOOKS"
        status={entry.status}
        label={BOOK_STATUS_META[entry.status].label}
        hint={BOOK_STATUS_DESC[entry.status]}
        actions={statusActions} />
    {/if}
    <span class="stage-pill">{m.common_Book()}</span>
    {#if detail.isAdult}
      <span class="stage-pill text-[#ff8b9d]">18+</span>
    {/if}
  {/snippet}

  {#if detail.subtitle}
    <p class="mt-2 text-lg">{detail.subtitle}</p>
  {/if}
  {#if detail.authors.length > 0}
    <p class="text-soft mt-2.5">{detail.authors.join(", ")}</p>
  {/if}
  <p class="mt-1">
    {joinMeta(
      detail.year,
      detail.genres.slice(0, 3).join(", "),
      detail.pageCount && m.work_friends_pages({ count: detail.pageCount }),
    )}
  </p>
  <div class="mt-3.5 flex flex-wrap gap-2 empty:hidden">
    {#if entry}
      <MyRatingBadge
        targetType="BOOK"
        targetId={entry.book.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
    <ExternalRatingChips ratings={detail.ratings} />
    {#if appConfig.socialEnabled && detail.commentTargetId}
      <FriendsRatingChip targetType="BOOK" targetId={detail.commentTargetId} />
    {/if}
  </div>

  {#snippet actions({ bar })}
    <WorkActions
      {bar}
      {primary}
      listTarget={{
        type: "BOOK",
        id: entry?.book.id ?? detail.commentTargetId,
        href: workPath({ domain: "BOOKS", sourceId: detail.sourceId }),
      }}
      favorite={entry?.favorite}
      {saving}
      onToggleFavorite={() => onPatch({ favorite: !entry?.favorite })}
      {onShare}
      {menu}>
      {#snippet secondary({ bar })}
        {#if entry && !bar}
          <TimerButton {timer} disabled={pageless} />
        {/if}
      {/snippet}
      {#snippet discussion()}
        {#if appConfig.socialEnabled && detail.commentTargetId}
          <CommentsPanel
            targetType="BOOK"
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
  {#if entry}
    {#key entry.id}
      <SessionsBlock
        bind:this={sessions}
        domain={BOOK_SESSIONS}
        {entry}
        title={detail.title}
        cycles={entry.readings}
        {detailKey}
        book={{
          pageCount: entry.referencePageCount ?? 0,
          currentPage: entry.currentPage,
        }}
        {figures}
        notice={pageless ? m.book_session_reference_missing() : null} />
    {/key}
  {/if}
{/snippet}

{#snippet synopsis()}
  {#if detail.overview}
    <SideBlock title={m.media_synopsis()}>
      <ClampedText
        text={detail.overview}
        lines={layout.compact ? 3 : 8}
        class="text-soft max-w-prose whitespace-pre-line" />
    </SideBlock>
  {/if}
{/snippet}

{#snippet firstSentence()}
  {#if detail.firstSentence}
    <SideBlock title={m.book_first_sentence()}>
      <p class="max-w-prose text-lg">« {detail.firstSentence} »</p>
    </SideBlock>
  {/if}
{/snippet}

{#snippet myRating()}
  {#if entry}
    <SideBlock title={m.reviews_your_rating()}>
      <MyRatingBlock
        targetType="BOOK"
        targetId={entry.book.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl}
        compact />
    </SideBlock>
  {/if}
{/snippet}

{#snippet whereToRead()}
  {#if hasLinks}
    <SideBlock title={readable ? m.book_where_to_read() : m.common_links()}>
      {#if detail.readOnlineUrl}
        <a
          href={detail.readOnlineUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="group mb-3 flex items-center gap-3">
          <span
            class="bg-surface-2 group-hover:bg-border grid h-11 w-11 shrink-0 place-items-center rounded-[10px] transition-colors duration-150">
            <Icon name="book" class="h-5 w-5" />
          </span>
          <span>
            <span
              class="group-hover:text-accent block font-semibold transition-colors">
              Open Library
            </span>
            <span class="text-dim block text-sm">{m.book_read_online()}</span>
          </span>
        </a>
      {/if}
      <ul class="flex flex-col items-start gap-1.5">
        {#if detail.website}
          <li>
            <a
              href={detail.website}
              target="_blank"
              rel="noopener noreferrer"
              class="link-accent">
              {m.book_open_library_link()}
            </a>
          </li>
        {/if}
        {#each detail.externalLinks as link (link.label)}
          <li>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              class="link-accent">
              {link.label} ↗
            </a>
          </li>
        {/each}
      </ul>
    </SideBlock>
  {/if}
{/snippet}

{#snippet friends()}
  {#if detail.commentTargetId}
    <FriendsBlock domain="BOOKS" data={friendsQuery.data} />
  {/if}
{/snippet}

{#snippet tracking()}
  {#if entry}
    {#key entry.id}
      <TrackingBlock
        note={entry.notes}
        placeholder={m.book_note_placeholder()}
        onNoteChange={(notes) => onPatch({ notes })}>
        {#snippet rows()}
          <OwnershipRow
            status={entry.ownershipStatus}
            source={entry.ownershipSource}
            options={BOOK_OWNERSHIP_STATUS_OPTIONS}
            sourcesByStatus={BOOK_OWNERSHIP_SOURCES}
            onChange={(status, ownershipSource) =>
              onPatch({
                ownershipStatus: status as BookEntryDto["ownershipStatus"],
                ownershipSource,
              })} />
          <LoanRow
            status={entry.ownershipStatus}
            loan={entry}
            onChange={onPatch} />
        {/snippet}
      </TrackingBlock>
    {/key}
  {/if}
{/snippet}

{#snippet details()}
  {@const facts = [
    { label: m.media_publisher(), value: detail.publisher },
    { label: m.book_pages(), value: detail.pageCount },
    { label: m.book_collection(), value: detail.series },
    {
      label: m.common_language(),
      value: editions.options.length > 0 ? null : detail.language,
    },
    { label: m.book_isbn(), value: detail.isbn },
    { label: m.book_editions(), value: detail.editionCount },
  ].filter((fact) => fact.value)}
  {#if detail.authorRefs.length + editions.options.length + facts.length > 0}
    <SideBlock title={m.common_details()}>
      <dl>
        {#if detail.authorRefs.length > 0}
          <DetailRow label={m.book_author()}>
            <CreatorNames refs={detail.authorRefs} />
          </DetailRow>
        {/if}
        {#each facts as fact (fact.label)}
          <DetailRow label={fact.label}>{fact.value}</DetailRow>
        {/each}
        {#if editions.options.length > 0}
          <DetailRow label={m.common_language()}>
            <Combobox
              inline
              label={m.common_language()}
              options={editions.options}
              values={[editions.value]}
              searchable={editions.options.length > 6}
              disabled={editions.loading}
              onChange={([value]) => editions.onChange(value)} />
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
        targetType="BOOK"
        targetId={detail.commentTargetId}
        title={detail.title}
        canParticipate={!!entry}
        {finished} />
    {/if}
    {#if entry}
      <ReviewsSection
        targetType="BOOK"
        targetId={entry.book.id}
        workTitle={detail.title}
        workImageUrl={detail.coverUrl} />
    {/if}
  </div>
{/snippet}

{#snippet around()}
  {#if saga}
    <BookSagaSection
      {saga}
      {sagaKey}
      sourceId={detail.sourceId}
      entryStatus={entry?.status ?? null} />
  {/if}
  <RelatedCarousel
    title={m.book_same_author()}
    items={toCarouselItems(
      detail.sameAuthorBooks.filter((b) => !sagaIds.has(b.sourceId)),
      "BOOKS",
    )} />
{/snippet}

<div class="mx-auto max-w-6xl px-5 pb-10 md:px-8 md:pb-14">
  {#if progress}
    <div class="mt-8">
      <WorkProgress
        {...progress}
        friends={progress.share === null
          ? []
          : friendsOnBar("BOOKS", friendsQuery.data)}>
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

  <!-- On a phone, one column: what the page is opened for comes first. -->
  {#if layout.oneColumn}
    <div class="mt-9 flex flex-col gap-10">
      {@render synopsis()}
      {@render sessionList()}
      {@render firstSentence()}
      {@render myRating()}
      {@render whereToRead()}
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
        {@render firstSentence()}
        {@render talk()}
      </div>
      <aside class="flex min-w-0 flex-col gap-10">
        {@render myRating()}
        {@render whereToRead()}
        {@render friends()}
        {@render tracking()}
        {@render details()}
      </aside>
    </div>
    <div class="mt-12 flex flex-col gap-11">
      {@render around()}
    </div>
  {/if}
</div>
