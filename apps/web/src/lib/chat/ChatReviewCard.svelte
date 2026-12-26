<script lang="ts">
  import type { MessageReviewDto } from "#lib/api/generated/contracts.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { ratingLabel, reviewedTitle } from "#lib/chat/attachments.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { fade } from "svelte/transition";

  let {
    review,
    mine,
    peerName = "",
  }: {
    review: MessageReviewDto;
    mine: boolean;
    peerName?: string;
  } = $props();

  const reduced = prefersReducedMotion();

  let revealed = $state(false);
  const title = $derived(review.target ? reviewedTitle(review.target) : "");
  // A season's or an episode's review lives in its episode list, not among
  // the work's: only a work's own review has a place to land on.
  const fullHref = $derived(
    review.target?.href && (review.target.seasonNumber ?? null) === null
      ? `${review.target.href}#review-${review.id}`
      : null,
  );

  function cellTone(cell: number) {
    if (cell <= review.rating) return "bg-accent";
    if (cell - 0.5 === review.rating) {
      return "bg-[linear-gradient(90deg,var(--accent)_50%,var(--gauge-off)_50%)]";
    }
    return "bg-(--gauge-off)";
  }
</script>

{#if isUiV2()}
  <!-- The work's picture across the top with the rating over it, then the
       words. -->
  <figure
    class="bg-surface-2 text-fg w-84 max-w-full overflow-hidden rounded-[20px]">
    <div class="relative flex h-27 items-end gap-3 px-4 pb-1.5">
      {#if review.target?.imageUrl}
        <img
          src={review.target.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          class="absolute inset-0 h-full w-full object-cover object-[50%_28%]" />
      {/if}
      <span
        class="absolute inset-0 bg-linear-to-b from-[color-mix(in_srgb,var(--surface-2)_12%,transparent)] to-[var(--surface-2)] to-95%"
      ></span>
      <span class="relative min-w-0 flex-1 pb-1 leading-tight font-bold">
        {#if review.target?.href}
          <a
            href={review.target.href}
            class="line-clamp-2 no-underline"
            onclick={() => chat.close()}>
            {title}
          </a>
        {:else}
          <span class="line-clamp-2">{title}</span>
        {/if}
      </span>
      <b
        class="font-display text-accent relative text-[2.75rem] leading-11 font-extrabold"
        role="img"
        aria-label={m.chat_review_rating({
          rating: ratingLabel(review.rating),
        })}>
        {ratingLabel(review.rating)}
      </b>
    </div>
    <div class="px-4 pt-2.5">
      {#if review.spoiler && !revealed}
        <button
          type="button"
          class="bg-surface mb-3 flex w-full items-center gap-2 rounded-xl px-3.5 py-3 text-left text-[0.9375rem] font-semibold transition-[filter] duration-150 hover:brightness-110"
          onclick={() => (revealed = true)}>
          <Icon name="eye-off" class="h-4 w-4 shrink-0" />
          {m.chat_spoiler_touch()}
        </button>
      {:else if review.text}
        <blockquote
          in:fade={{ duration: reduced ? 0 : 150 }}
          class="font-display mb-3 line-clamp-6 text-lg leading-6 font-semibold whitespace-pre-line">
          {review.text}
        </blockquote>
      {/if}
    </div>
    <figcaption
      class="flex items-baseline justify-between gap-3 px-4 pb-4 text-[0.90625rem]">
      <span class="text-soft min-w-0 truncate">
        {mine ? m.chat_review_by_you() : m.chat_review_by({ name: peerName })}
      </span>
      {#if fullHref}
        <a
          href={fullHref}
          class="link-accent shrink-0"
          onclick={() => chat.close()}>
          {m.chat_review_all()}
        </a>
      {/if}
    </figcaption>
  </figure>
{:else}
  <!-- The reviewer's words first, the rating as a gauge under them. -->
  <figure
    class="border-border bg-surface text-fg flex w-72 max-w-full flex-col gap-2.5 rounded-2xl border p-3.5 [--gauge-off:var(--surface-2)]">
    {#if review.spoiler && !revealed}
      <button
        type="button"
        class="text-fg flex items-center gap-2 rounded-xl bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--accent)_22%,transparent)_0_8px,var(--surface-2)_8px_16px)] px-3.5 py-3 text-left text-sm font-bold transition-[filter] duration-150 hover:brightness-110"
        onclick={() => (revealed = true)}>
        <Icon name="eye-off" class="h-4 w-4 shrink-0" />
        {m.chat_review_spoiler()}
      </button>
    {:else if review.text}
      <blockquote
        in:fade={{ duration: reduced ? 0 : 150 }}
        class="font-display line-clamp-6 text-[1.02rem] leading-snug font-semibold whitespace-pre-line">
        <span class="text-accent">
          {m.chat_review_quote_open()}
        </span>{review.text}<span class="text-accent">
          {m.chat_review_quote_close()}
        </span>
      </blockquote>
    {/if}

    <span
      class="grid grid-cols-10 gap-[3px]"
      role="img"
      aria-label={m.chat_review_rating({ rating: ratingLabel(review.rating) })}>
      {#each Array.from({ length: 10 }, (_, i) => i + 1) as cell (cell)}
        <i class="h-[7px] rounded-[2px] {cellTone(cell)}"></i>
      {/each}
    </span>

    <figcaption class="flex flex-col gap-2">
      <span class="text-dim flex items-center gap-2 text-[0.82rem]">
        {#if review.target}
          <span
            class="aspect-square w-[22px] shrink-0 overflow-hidden rounded-full">
            <Poster
              src={review.target.imageUrl}
              title={review.target.title}
              alt=""
              caption={false} />
          </span>
        {/if}
        <span class="min-w-0 truncate">
          {#if review.target?.href}
            <a
              href={review.target.href}
              class="text-fg hover:text-accent font-semibold no-underline transition-colors duration-150"
              onclick={() => chat.close()}>
              {title}
            </a>
          {:else}
            <b class="text-fg font-semibold">{title}</b>
          {/if}
          · {mine ? m.chat_review_mine() : m.chat_review_theirs()}
        </span>
        <span
          class="text-accent ml-auto shrink-0 font-mono text-base font-bold">
          {ratingLabel(review.rating)}
        </span>
      </span>
      {#if fullHref}
        <a
          href={fullHref}
          class="text-accent group -mt-0.5 flex items-center gap-1 self-start text-xs font-semibold no-underline"
          onclick={() => chat.close()}>
          {m.chat_review_read_full()}
          <Icon
            name="arrow-right"
            class="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </a>
      {/if}
    </figcaption>
  </figure>
{/if}
