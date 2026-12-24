<script lang="ts">
  import { formatRating } from "#lib/ui/format.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { createMyReview } from "#lib/reviews/my-review.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { WorkTargetType } from "@loomkeep/shared/enums";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "../ui/Icon.svelte";
  import ReviewFormModal from "./ReviewFormModal.svelte";

  // The viewer's rating in a detail page's hero, opening the review modal in
  // place — rating a work shouldn't require scrolling to the reviews section.
  let {
    targetType,
    targetId,
    workTitle,
    workMeta,
    workImageUrl,
    overlay = false,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    workTitle: string;
    workMeta?: string;
    workImageUrl?: string | null;
    /** Sits on a backdrop image (media hero) rather than the page surface. */
    overlay?: boolean;
  } = $props();

  const mine = createMyReview(() => ({ targetType, targetId }));
  const myReview = $derived(mine.review);

  let editing = $state(false);
</script>

{#if mine.loaded && isUiV2()}
  <button type="button" class="stage-chip" onclick={() => (editing = true)}>
    <Icon
      name="star"
      class="h-4 w-4 {myReview ? 'fill-[#f5b841] text-[#f5b841]' : ''}" />
    {#if myReview}
      <span class="sr-only">{m.reviews_my_rating()}</span>
      {formatRating(myReview.rating)}
    {:else}
      {m.reviews_rate_cta()}
    {/if}
  </button>
{:else if mine.loaded}
  <button
    type="button"
    class="relative inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold transition-[filter,transform] after:absolute after:inset-x-0 after:-inset-y-2.5 hover:brightness-110 active:scale-[0.97] {overlay
      ? 'bg-white/15 text-white backdrop-blur'
      : 'bg-accent/15 text-accent'}"
    onclick={() => (editing = true)}>
    <Icon name="star" class="h-3.5 w-3.5" />
    {#if myReview}
      <span>{m.reviews_my_rating()}</span>
      <span class="font-mono font-bold tabular-nums">
        {formatRating(myReview.rating)}<span class="opacity-60">/10</span>
      </span>
    {:else}
      <span>{m.reviews_rate_cta()}</span>
      <span class="font-mono opacity-60">–/10</span>
    {/if}
  </button>
{/if}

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
