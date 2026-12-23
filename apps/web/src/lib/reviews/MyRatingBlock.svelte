<script lang="ts">
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { createQuickRating } from "#lib/reviews/quick-rating.svelte.js";
  import type { WorkTargetType } from "@loomkeep/shared/enums";
  import RatingWave from "./RatingWave.svelte";
  import ReviewFormModal from "./ReviewFormModal.svelte";

  // The viewer's rating on a V2 page or panel: a wave that saves as it is
  // touched, then the way to the review window for the words.
  let {
    targetType,
    targetId,
    workTitle,
    workMeta,
    workImageUrl,
    compact = false,
    showText = false,
    onSaved,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    workTitle: string;
    workMeta?: string;
    workImageUrl?: string | null;
    compact?: boolean;
    /** Repeats the review's text under the wave. */
    showText?: boolean;
    /** After any change, for a page that shows the rating elsewhere. */
    onSaved?: () => void;
  } = $props();

  const quick = createQuickRating(
    () => ({ targetType, targetId }),
    () => onSaved?.(),
  );
  let editing = $state(false);
</script>

{#snippet write()}
  <button type="button" class="link-accent" onclick={() => (editing = true)}>
    {quick.review?.text ? m.reviews_edit_yours() : m.reviews_write_yours()}
  </button>
{/snippet}

{#if quick.loaded}
  <RatingWave
    value={quick.rating}
    onChange={quick.rate}
    {compact}
    aside={compact ? undefined : write} />
  {#if compact}
    <p class="mt-2">{@render write()}</p>
  {/if}
  {#if showText && quick.review?.text}
    <p class="text-soft mt-2 line-clamp-4 whitespace-pre-line">
      « {quick.review.text} »
    </p>
  {/if}
{:else}
  <div class="skeleton h-28 rounded-xl"></div>
{/if}

{#if editing}
  <ReviewFormModal
    title={workTitle}
    meta={workMeta}
    imageUrl={workImageUrl}
    {targetType}
    {targetId}
    review={quick.review}
    defaultVisibility={auth.user?.defaultReviewVisibility ?? "FRIENDS"}
    onClose={() => (editing = false)}
    onSaved={(review) => {
      quick.set(review);
      onSaved?.();
    }}
    onDeleted={() => quick.set(null)}
    onRestored={quick.refresh} />
{/if}
