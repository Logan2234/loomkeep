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
    <span class="w-10 shrink-0 overflow-hidden rounded-[7px]">
      <Poster
        src={review.target.imageUrl}
        title={review.target.title}
        alt=""
        caption={false} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5">
        <span class="truncate text-base font-semibold">
          {reviewedTitle(review.target)}
        </span>
        {#if review.spoilerTag}
          <span
            class="border-accent text-accent shrink-0 rounded-full border px-1.5 font-mono text-[0.6rem] font-bold tracking-wider uppercase">
            {m.reviews_spoiler_tag()}
          </span>
        {/if}
      </span>
      <span
        class="text-soft line-clamp-2 text-xs text-[14.5px] leading-snug whitespace-normal">
        {review.text ?? m.chat_review_rating_only()}
      </span>
    </span>
    <span class="text-accent font-display shrink-0 text-2xl font-extrabold">
      {ratingLabel(review.rating)}<span class="sr-only"> /10 </span>
    </span>
  {/snippet}
</ChatPicker>
