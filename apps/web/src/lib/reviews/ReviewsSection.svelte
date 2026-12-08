<script lang="ts">
  import type { ReviewDto } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import {
    getReviewsForTarget,
    reportReview,
    unvoteReview,
    voteReview,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { formatNumber } from "#lib/ui/format.js";
  import { createMyReview } from "#lib/reviews/my-review.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    arrangeReviews,
    summarizeReviews,
    type ReviewArrangement,
  } from "#lib/reviews/review-community.js";
  import type {
    ReportCategory,
    ReportMotif,
    WorkTargetType,
    ReviewVoteValue,
  } from "@loomkeep/shared/enums";
  import Icon from "../ui/Icon.svelte";
  import ReportModal from "../reports/ReportModal.svelte";
  import ReviewCard from "./ReviewCard.svelte";
  import ReviewFormModal from "./ReviewFormModal.svelte";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";

  // Always-visible review section for a work's detail page: a community
  // summary, the viewer's own review (add/edit via the shared modal) and
  // everyone else's, visibility-filtered server-side. Anchored at the very
  // bottom of the page — or, for a season/episode target, embedded directly
  // inside a Modal (EpisodesSection), in which case `compact` drops the top
  // margin the Modal's own heading already accounts for.
  let {
    targetType,
    targetId,
    workTitle,
    workMeta,
    workImageUrl,
    compact = false,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    workTitle: string;
    /** Forwarded to the review modal's timecode line. */
    workMeta?: string;
    /** Forwarded to the review modal's thumbnail. */
    workImageUrl?: string | null;
    compact?: boolean;
  } = $props();

  // Below this, an average and a histogram say less than the cards do.
  const SUMMARY_MIN_REVIEWS = 3;

  const queryClient = useQueryClient();

  const mine = createMyReview(() => ({ targetType, targetId }));
  const myReview = $derived(mine.review);

  const communityQuery = createApiQuery(() => ({
    key: keys.reviews.community(targetType, targetId),
    fetch: () => getReviewsForTarget(targetType, targetId),
    enabled: appConfig.socialEnabled,
  }));
  const allReviews = $derived(communityQuery.data ?? []);
  const communityLoaded = $derived(!communityQuery.loading);

  let editing = $state(false);
  let reportingId = $state<string | null>(null);
  const reportingSubject = $derived.by(() => {
    const review = allReviews.find((r) => r.id === reportingId);
    if (!review) return undefined;
    return {
      title: review.author?.displayName ?? m.reviews_report_title(),
      detail: review.text,
    };
  });
  let arrangement = $state<ReviewArrangement>("useful");

  // `listForTarget` always includes the viewer's own review — keep the
  // community list to everyone else so it isn't shown twice. The summary
  // takes the viewer's review from its own query, which a save updates
  // immediately, instead of the community copy fetched before it.
  const othersReviews = $derived(
    allReviews.filter((r) => r.author?.id !== auth.user?.id),
  );
  const ratedReviews = $derived(
    myReview ? [myReview, ...othersReviews] : othersReviews,
  );
  // A vote rewrites the community cache without touching any rating, so the
  // summary only recomputes when the ratings themselves change.
  const ratingsKey = $derived(
    ratedReviews.map((r) => `${r.rating}:${r.byFriend}`).join(","),
  );
  const summary = $derived.by(() => {
    void ratingsKey;
    return untrack(() => summarizeReviews(ratedReviews));
  });
  const showSummary = $derived(summary.count >= SUMMARY_MIN_REVIEWS);
  const mostCommon = $derived(Math.max(...summary.distribution));
  const myBucket = $derived(myReview ? Math.round(myReview.rating) : null);
  const shownOthers = $derived(arrangeReviews(othersReviews, arrangement));
  const showMineInList = $derived(!!myReview && arrangement !== "friends");
  const mineCardShown = $derived(
    !!myReview && (showMineInList || !appConfig.socialEnabled),
  );

  const ARRANGEMENTS: { value: ReviewArrangement; label: () => string }[] = [
    { value: "useful", label: m.reviews_sort_useful },
    { value: "recent", label: m.reviews_sort_recent },
    { value: "friends", label: m.common_friends },
  ];

  function formatAverage(value: number): string {
    return formatNumber(value, { maximumFractionDigits: 1 });
  }

  // Reddit-style: clicking the already-active direction removes the vote,
  // clicking the other one replaces it. One in-flight vote at a time.
  const voteMut = createApiMutation(() => ({
    mutate: async (args: { review: ReviewDto; value: ReviewVoteValue }) => {
      if (args.review.myVote === args.value) {
        const { score } = await unvoteReview(args.review.id);
        return { score, myVote: null as ReviewVoteValue | null };
      }
      const { score, myVote } = await voteReview(args.review.id, args.value);
      return { score, myVote };
    },
    onSuccess: (result, args) => {
      queryClient.setQueryData(
        keys.reviews.community(targetType, targetId),
        (old: ReviewDto[] | undefined) =>
          old?.map((r) =>
            r.id === args.review.id
              ? { ...r, voteScore: result.score, myVote: result.myVote }
              : r,
          ),
      );
    },
  }));

  function isVoting(id: string): boolean {
    return voteMut.loading && voteMut.variables?.review.id === id;
  }

  const reportMut = createApiMutation(() => ({
    mutate: (args: {
      reviewId: string;
      category: ReportCategory;
      motif?: ReportMotif;
      reason?: string;
    }) => reportReview(args.reviewId, args.category, args.motif, args.reason),
    successToast: m.reviews_reported(),
    errorToast: true,
    onSuccess: () => (reportingId = null),
  }));

  function submitReport(report: {
    category: ReportCategory;
    motif?: ReportMotif;
    reason?: string;
  }) {
    if (reportingId) reportMut.mutate({ reviewId: reportingId, ...report });
  }
</script>

<section class={compact ? "" : "mt-6"}>
  <div class="mb-3 flex items-center gap-2">
    <h2
      class="font-display flex min-w-0 flex-1 items-center gap-2 text-xl font-bold">
      {#if appConfig.socialEnabled}
        {m.reviews_section_community_title({ count: othersReviews.length })}
      {:else}
        {m.reviews_section_my_review_title()}
      {/if}
    </h2>
    <div class="flex shrink-0 items-center gap-1">
      <!-- My review's own card carries "Edit"; this one is for when it's absent. -->
      {#if mine.loaded && !mineCardShown}
        <button class="btn btn-ghost btn-sm" onclick={() => (editing = true)}>
          {myReview ? m.common_edit() : m.common_add()}
        </button>
      {/if}
    </div>
  </div>

  <div class="flex flex-col gap-2.5">
    {#if appConfig.socialEnabled && showSummary}
      <div class="card grid grid-cols-[auto_1fr] items-center gap-4.5 p-4">
        <div class="flex flex-col items-start">
          <span
            class="font-display text-[2.6rem] leading-none font-extrabold tabular-nums">
            {formatAverage(summary.average!)}<span
              class="timecode text-[0.8rem] font-normal">
              &nbsp;/10
            </span>
          </span>
          <span class="text-dim mt-1 text-xs">
            {summary.count === 1
              ? m.reviews_count_one({ count: summary.count })
              : m.reviews_count_other({ count: summary.count })}
          </span>
          {#if summary.friendsAverage !== null}
            <span
              class="mt-2 flex items-center gap-1.5 text-xs"
              title={m.reviews_friends_average()}>
              <Icon name="users" class="text-dim h-3.5 w-3.5" />
              {m.common_friends()}
              <b class="text-accent font-mono">
                {formatAverage(summary.friendsAverage)}
              </b>
            </span>
          {/if}
        </div>

        <div
          class="grid h-21.5 grid-cols-11 items-end gap-0.75"
          role="img"
          aria-label={m.reviews_distribution_label()}>
          {#each summary.distribution as count, rating (rating)}
            <div
              class="flex h-full flex-col items-center gap-0.75"
              title={m.reviews_distribution_bar({ count, rating })}>
              <div class="border-border flex w-full flex-1 items-end border-b">
                {#if count > 0}
                  <i
                    class="block min-h-0.5 w-full rounded-t-[3px]"
                    class:histogram-bar={count !== mostCommon}
                    class:bg-accent={count === mostCommon}
                    class:ring-fg={rating === myBucket}
                    class:ring-2={rating === myBucket}
                    class:ring-inset={rating === myBucket}
                    style="height: {(count / mostCommon) * 100}%"></i>
                {/if}
              </div>
              <span class="timecode text-micro">{rating}</span>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if appConfig.socialEnabled && othersReviews.length > 0}
      <div class="max-w-full overflow-x-auto">
        <SegmentedControl
          label={m.reviews_sort_label()}
          options={ARRANGEMENTS.map((option) => ({
            value: option.value,
            label: option.label(),
          }))}
          value={arrangement}
          onChange={(value) => (arrangement = value)} />
      </div>
    {/if}

    {#if myReview && mineCardShown}
      <ReviewCard review={myReview} mine onEdit={() => (editing = true)} />
    {/if}

    {#if appConfig.socialEnabled}
      {#if communityLoaded && othersReviews.length === 0}
        <EmptyState compact art="star">
          {m.reviews_section_empty_community()}
        </EmptyState>
      {:else if arrangement === "friends" && shownOthers.length === 0}
        <p class="text-dim text-sm">{m.reviews_filter_friends_empty()}</p>
      {:else}
        {#each shownOthers as review (review.id)}
          <ReviewCard
            {review}
            voting={isVoting(review.id)}
            votesLocked={voteMut.loading}
            onVote={(value) => voteMut.mutate({ review, value })}
            onReport={() => (reportingId = review.id)} />
        {/each}
      {/if}
    {/if}
  </div>
</section>

{#if editing}
  <ReviewFormModal
    title={workTitle}
    meta={workMeta}
    imageUrl={workImageUrl}
    {targetType}
    {targetId}
    review={myReview}
    defaultVisibility={auth.user?.defaultReviewVisibility ?? "FRIENDS"}
    onClose={() => (editing = false)}
    onSaved={mine.set}
    onDeleted={() => mine.set(null)}
    onRestored={mine.refresh} />
{/if}

{#if reportingId}
  <ReportModal
    title={m.reviews_report_title()}
    targetType="REVIEW"
    subject={reportingSubject}
    onClose={() => (reportingId = null)}
    onSubmit={submitReport} />
{/if}

<style>
  .histogram-bar {
    background: color-mix(in srgb, var(--accent) 35%, var(--surface-2));
  }
</style>
