<script lang="ts">
  import type { MyReviewDto } from "#lib/api/generated/contracts.js";
  import { REVIEW_TARGET_LABEL } from "#lib/constants/review-targets.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import SelectionTick from "#lib/library/SelectionTick.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { seasonEpisodeLabel } from "#lib/reviews/review-target-label.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatRating,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import {
    isDomainEnabled,
    targetDomain,
  } from "#lib/work/domain-availability.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Poster from "#lib/work/Poster.svelte";

  let {
    review,
    selecting,
    selected,
    onToggle,
    onEdit,
  }: {
    review: MyReviewDto;
    selecting: boolean;
    selected: boolean;
    onToggle: () => void;
    onEdit: () => void;
  } = $props();

  const domain = $derived(targetDomain(review.targetType));
  const off = $derived(!isDomainEnabled(domain));
  const href = $derived(off ? null : (review.target?.href ?? null));
  const title = $derived(review.target?.title ?? m.common_work());
  const imageUrl = $derived(review.target?.imageUrl ?? null);
  const isPublic = $derived(review.visibility === "PUBLIC");
</script>

<div
  class="group relative isolate grid grid-cols-[4rem_minmax(0,1fr)_auto] items-start gap-3.5 py-4 max-[359px]:grid-cols-[3.5rem_minmax(0,1fr)_auto] max-[359px]:gap-2.5 md:grid-cols-[5.75rem_minmax(0,1fr)_auto] md:gap-6 md:py-5 {off
    ? 'opacity-70'
    : ''}">
  <div class="relative">
    <CoverFrame
      src={imageUrl}
      class="pickable-cover rounded-xl {selected ? 'picked-cover' : ''}">
      <Poster
        src={imageUrl}
        {title}
        alt=""
        caption={false}
        square={hasSquareCovers(domain)} />
    </CoverFrame>
    {#if selecting}
      <SelectionTick
        on={selected}
        class="pointer-events-none absolute top-1.5 right-1.5 h-6 w-6" />
    {/if}
  </div>

  <div class="min-w-0">
    <div class="flex items-center gap-1">
      <h2
        class="font-display min-w-0 text-lg leading-tight font-bold wrap-anywhere md:text-xl">
        {#if selecting}
          <button
            type="button"
            class="focus-visible:after:outline-accent text-left after:absolute after:inset-0 after:z-1 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2"
            aria-pressed={selected}
            onclick={onToggle}>
            {title}
          </button>
        {:else if href}
          <a
            {href}
            class="focus-visible:after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2">
            {title}
          </a>
        {:else}
          {title}
        {/if}
      </h2>
      {#if off}<DomainOffMark {domain} class="-my-1.5 shrink-0" />{/if}
    </div>
    <p class="text-dim mt-1 flex flex-wrap items-center gap-x-1.5 text-sm">
      {seasonEpisodeLabel(review) ?? REVIEW_TARGET_LABEL[review.targetType]} ·
      {formatDate(review.createdAt, DATE_MEDIUM_OPTIONS)}
      {#if appConfig.socialEnabled}
        {@const label = isPublic ? m.common_public() : m.common_friends()}
        <span title={label}>
          <Icon name={isPublic ? "globe" : "users"} class="h-4 w-4" />
          <span class="sr-only">{label}</span>
        </span>
      {/if}
      {#if review.spoilerTag}
        <span class="text-warning font-semibold">
          {m.reviews_spoiler_tag()}
        </span>
      {/if}
    </p>
    {#if review.text}
      <p
        class="text-soft mt-2 line-clamp-6 max-w-[62ch] leading-relaxed wrap-anywhere whitespace-pre-line">
        {review.text}
      </p>
    {:else}
      <p class="text-dim mt-2">{m.reviews_no_text()}</p>
    {/if}
  </div>

  <div class="flex flex-col items-end gap-1">
    <span
      class="font-display text-accent text-3xl leading-none font-extrabold md:text-[2.75rem]">
      <span class="sr-only">{m.reviews_my_rating()}</span>
      {formatRating(review.rating)}
    </span>
    {#if !selecting}
      <button
        type="button"
        class="btn-icon relative z-1 -mr-2 h-10 w-10 transition-[background-color,color,opacity] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
        aria-label={m.reviews_edit()}
        title={m.reviews_edit()}
        onclick={onEdit}>
        <Icon name="edit" class="h-4.5 w-4.5" />
      </button>
    {/if}
  </div>
</div>
