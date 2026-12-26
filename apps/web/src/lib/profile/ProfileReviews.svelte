<script lang="ts">
  import { formatRating } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import { REVIEW_TARGET_LABEL } from "#lib/constants/review-targets.js";

  import { getMyReviews } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import {
    isDomainEnabled,
    targetDomain,
  } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import { seasonEpisodeLabel } from "#lib/reviews/review-target-label.js";

  const PREVIEW_COUNT = 3;

  const reviewsQuery = createApiQuery(() => ({
    key: keys.profile.myReviews(),
    fetch: getMyReviews,
  }));

  const reviews = $derived((reviewsQuery.data ?? []).slice(0, PREVIEW_COUNT));
</script>

{#if reviews.length > 0}
  {#snippet all()}
    <a href="/app/reviews" class="link-accent">{m.common_view_all()}</a>
  {/snippet}
  <SideBlock title={m.profile_reviews_title()} action={all}>
    <ul>
      {#each reviews as review (review.id)}
        {@const domain = targetDomain(review.targetType)}
        {@const off = !isDomainEnabled(domain)}
        {@const href = off ? undefined : (review.target?.href ?? undefined)}
        {@const title = review.target?.title ?? m.common_work()}
        <li class="flex items-center {off ? 'opacity-70' : ''}">
          <svelte:element
            this={href ? "a" : "div"}
            {href}
            class="-mx-3 flex min-w-0 flex-1 items-center gap-4 rounded-xl px-3 py-2.5 {href
              ? 'hover:bg-hover transition-colors duration-150'
              : ''}">
            <Poster
              src={review.target?.imageUrl}
              {title}
              alt=""
              caption={false}
              containerClass="w-13 shrink-0 {hasSquareCovers(domain)
                ? 'aspect-square'
                : 'aspect-2/3'}"
              class="h-full w-full rounded-lg object-cover" />
            <span class="min-w-0 flex-1">
              <span class="block leading-snug wrap-anywhere">
                <b>{title}</b>
                <span class="text-dim text-sm whitespace-nowrap">
                  {seasonEpisodeLabel(review) ??
                    REVIEW_TARGET_LABEL[review.targetType]}
                  {#if appConfig.socialEnabled}
                    {@const isPublic = review.visibility === "PUBLIC"}
                    {@const label = isPublic
                      ? m.common_public()
                      : m.common_friends()}
                    <span title={label}>
                      <Icon
                        name={isPublic ? "globe" : "users"}
                        class="ml-1 inline h-3.5 w-3.5 align-[-0.125em]" />
                      <span class="sr-only">{label}</span>
                    </span>
                  {/if}
                </span>
              </span>
              {#if review.text}
                <span class="text-soft mt-0.5 line-clamp-1 text-sm">
                  {review.text}
                </span>
              {/if}
            </span>
            <span
              class="font-display text-accent shrink-0 text-3xl leading-none font-extrabold">
              {formatRating(review.rating)}
              <span class="sr-only">/10</span>
            </span>
          </svelte:element>
          {#if off}<DomainOffMark {domain} class="shrink-0" />{/if}
        </li>
      {/each}
    </ul>
  </SideBlock>
{/if}
