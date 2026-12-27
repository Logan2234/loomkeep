<script lang="ts">
  import type { MyReviewDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getMyReviews } from "#lib/api/reviews.js";
  import {
    ratingLabel,
    reviewChoices,
    reviewedTitle,
  } from "#lib/chat/attachments.js";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import ChatPicker from "./ChatPicker.svelte";

  let {
    query,
    onpick,
    oncancel,
  }: {
    /** What follows `/review `. */
    query: string;
    onpick: (review: MyReviewDto) => void;
    oncancel: () => void;
  } = $props();

  const reviewsQuery = createApiQuery(() => ({
    key: keys.profile.myReviews(),
    fetch: getMyReviews,
  }));
  const reviews = $derived(reviewChoices(reviewsQuery.data ?? [], query));

  let picker = $state<{ handleKey: (event: KeyboardEvent) => boolean } | null>(
    null,
  );

  export function handleKey(event: KeyboardEvent): boolean {
    return picker?.handleKey(event) ?? false;
  }
</script>

<ChatPicker
  bind:this={picker}
  items={reviews}
  key={(review) => review.id}
  label={m.chat_review_picker()}
  title={m.chat_review_picker()}
  empty={reviewsQuery.loading ? m.common_loading() : m.chat_review_empty()}
  {onpick}
  {oncancel}>
  {#snippet row(review)}
    <span
      class="v2:w-10 v2:rounded-[7px] w-[26px] shrink-0 overflow-hidden rounded">
      <Poster
        src={review.target.imageUrl}
        title={review.target.title}
        alt=""
        caption={false} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5">
        <span class="v2:text-base truncate text-sm font-semibold">
          {reviewedTitle(review.target)}
        </span>
        {#if review.spoilerTag}
          <span
            class="border-accent text-accent v2:bg-accent/15 v2:rounded-md v2:border-0 v2:px-2 v2:py-0.5 v2:text-xs v2:font-semibold v2:tracking-normal v2:normal-case shrink-0 rounded-full border px-1.5 font-mono text-[0.6rem] font-bold tracking-wider uppercase">
            {m.reviews_spoiler_tag()}
          </span>
        {/if}
      </span>
      <span
        class="text-dim v2:text-soft v2:line-clamp-2 v2:text-[0.90625rem] v2:leading-snug v2:whitespace-normal block truncate text-xs">
        {review.text ?? m.chat_review_rating_only()}
      </span>
    </span>
    <span
      class="text-accent v2:font-display v2:text-2xl v2:font-extrabold shrink-0 font-mono text-sm font-bold">
      {ratingLabel(review.rating)}{#if isUiV2()}<span class="sr-only">
          /10
        </span>{:else}/10{/if}
    </span>
  {/snippet}
</ChatPicker>
