<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getSocialStats } from "#lib/api/stats.js";
  import { m } from "#lib/paraglide/messages.js";
  import Columns from "#lib/stats/Columns.svelte";
  import Figure from "#lib/stats/Figure.svelte";
  import SeeMore from "#lib/ui/SeeMore.svelte";
  import {
    formatMonth,
    formatNumber,
    PERCENT_OPTIONS,
  } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { slide } from "svelte/transition";

  // What one shares with the others: the essentials, the rest unfolded.
  const reduced = prefersReducedMotion();
  const statsQuery = createApiQuery(() => ({
    key: keys.stats.social(),
    fetch: getSocialStats,
  }));
  const social = $derived(statsQuery.data);
  let expanded = $state(false);

  const comparison = $derived.by(() => {
    if (!social) return "";
    const vs = social.ratingVsCommunity;
    if (!vs.sufficientData) {
      return m.stats_social_insufficient_comparison({ count: vs.sampleSize });
    }
    const said = {
      yours: formatNumber(vs.yourAverage),
      community: formatNumber(vs.communityAverage),
      count: formatNumber(vs.sampleSize),
    };
    const delta = Math.round((vs.yourAverage - vs.communityAverage) * 10);
    if (delta > 0) return m.stats_vs_higher(said);
    return delta < 0 ? m.stats_vs_lower(said) : m.stats_vs_same(said);
  });

  const perMonth = (rows: { month: string; count: number }[]) =>
    rows.map((row) => ({ label: formatMonth(row.month), value: row.count }));
</script>

{#if statsQuery.error}
  <p class="text-danger text-sm">{statsQuery.error}</p>
{:else if social}
  <SideBlock title={m.stats_with_others()}>
    <div class="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-4">
      <Figure
        value={social.reviewsWritten}
        label={m.stats_social_reviews()}
        hint={social.avgReviewLength === null
          ? null
          : social.avgReviewLength === 1
            ? m.stats_social_review_length_one({ count: 1 })
            : m.stats_social_review_length({
                count: social.avgReviewLength,
              })} />
      <Figure
        value={social.commentsWritten}
        label={m.common_comments()}
        hint={m.stats_social_spoiler_ratio({
          percent: formatNumber(social.spoilerCommentRatio, PERCENT_OPTIONS),
        })} />
      <Figure
        value={social.helpfulVotesReceived}
        label={m.stats_social_helpful_votes()}
        hint={social.mostVotedReviewVotes === null
          ? null
          : m.stats_social_top_review_votes({
              count: social.mostVotedReviewVotes,
            })} />
      <Figure
        value={social.listsWritten}
        label={m.stats_social_lists()}
        hint={social.listsPublicCount === 1
          ? m.stats_social_public_list({ count: 1 })
          : m.stats_social_public_lists({ count: social.listsPublicCount })} />
    </div>
    <p class="text-soft mt-5">{comparison}</p>

    {#if expanded}
      <div transition:slide={{ duration: reduced ? 0 : 260 }}>
        <div class="grid grid-cols-2 gap-x-5 gap-y-6 pt-7 md:grid-cols-5">
          <Figure
            value={social.rootCommentsCount}
            label={m.stats_social_started()} />
          <Figure
            value={social.replyCommentsCount}
            label={m.common_replies()} />
          <Figure
            value={social.reactionsGiven}
            label={m.stats_social_reactions_given()} />
          <Figure
            value={social.reactionsReceived}
            label={m.stats_social_reactions_received()} />
          <Figure
            value={social.reviewRevisionsCount}
            label={m.stats_social_review_revisions()} />
        </div>
        <div class="grid gap-x-14 gap-y-11 pt-11 md:grid-cols-2">
          <SideBlock
            title={m.stats_social_new_followers()}
            note={m.stats_social_reciprocity({
              percent: formatNumber(
                social.followerReciprocityRate,
                PERCENT_OPTIONS,
              ),
            })}>
            <Columns
              points={perMonth(social.newFollowersByMonth)}
              label={m.stats_social_new_followers()} />
          </SideBlock>
          <SideBlock
            title={m.stats_social_monthly_activity()}
            note={social.contributionStreakDays > 0
              ? `${m.gamification_current_streak_label()} ${m.common_day_count_short(
                  { days: social.contributionStreakDays },
                )}`
              : null}>
            <Columns
              points={perMonth(social.socialActivityByMonth)}
              label={m.stats_social_monthly_activity()} />
          </SideBlock>
        </div>
      </div>
    {/if}
    <SeeMore
      {expanded}
      more={m.stats_social_detail()}
      onclick={() => (expanded = !expanded)}
      class="mt-4" />
  </SideBlock>
{/if}
