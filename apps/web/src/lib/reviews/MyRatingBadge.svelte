<script lang="ts">
  import { formatRating } from "#lib/ui/format.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { createMyReview } from "#lib/reviews/my-review.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { WorkTargetType } from "@loomkeep/shared/enums";
  import Icon from "../ui/Icon.svelte";
  import ReviewFormModal from "./ReviewFormModal.svelte";

  // The viewer's rating in a detail page's hero, opening the review modal in
  // place — rating a work shouldn't require scrolling to the reviews section.
  let {
    targetType,
    targetId,
    workTitle,
    workImageUrl,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    workTitle: string;
    workImageUrl?: string | null;
  } = $props();

  const mine = createMyReview(() => ({ targetType, targetId }));
  const myReview = $derived(mine.review);

  let editing = $state(false);
</script>

{#if mine.loaded}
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
{/if}

{#if editing}
  <ReviewFormModal
    title={workTitle}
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
