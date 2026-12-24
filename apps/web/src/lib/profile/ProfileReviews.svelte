<script lang="ts">
  import { formatRating } from "#lib/ui/format.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    REVIEW_TARGET_LABEL,
    REVIEW_TARGET_HUE,
  } from "#lib/constants/review-targets.js";

  import { getMyReviews } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import DomainOffMark from "#lib/work/DomainOffMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import ProfileSectionHeading from "#lib/profile/ProfileSectionHeading.svelte";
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

{#if isUiV2() && reviews.length > 0}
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
{:else if !reviewsQuery.loading && reviews.length > 0}
  <section>
    <ProfileSectionHeading label={m.profile_reviews_title()}>
      {#snippet action()}
        <a href="/app/reviews" class="btn-text group shrink-0">
          {m.common_manage()}
          <Icon
            name="arrow-right"
            class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </a>
      {/snippet}
    </ProfileSectionHeading>
    <ul class="divide-border/70 flex flex-col divide-y">
      {#each reviews as review (review.id)}
        {@const domain = targetDomain(review.targetType)}
        {@const off = !isDomainEnabled(domain)}
        {@const href = off ? null : review.target?.href}
        <!-- A domain the viewer turned off: a warning instead of the link,
             as on /app/reviews. -->
        <li
          class="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors {href
            ? 'hover:bg-surface-2'
            : ''}">
          <svelte:element
            this={href ? "a" : "div"}
            href={href ?? undefined}
            class="flex min-w-0 flex-1 items-center gap-3 {href
              ? 'group'
              : ''}">
            <Poster
              src={review.target?.imageUrl}
              title={review.target?.title ?? m.common_work()}
              alt=""
              caption={false}
              containerClass="h-16 w-12 shrink-0"
              class="h-16 w-12 shrink-0 rounded-md object-cover {off
                ? 'opacity-70'
                : ''}">
              {#snippet fallback()}
                {@const hue =
                  REVIEW_TARGET_HUE[review.targetType] ?? "var(--dim)"}
                <div
                  class="flex h-16 w-12 shrink-0 items-center justify-center rounded-md font-mono text-sm font-bold"
                  style="background: linear-gradient(155deg, color-mix(in srgb, {hue} 55%, var(--surface-2)), color-mix(in srgb, {hue} 12%, var(--surface-2))); color: color-mix(in srgb, {hue} 85%, var(--fg));">
                  {REVIEW_TARGET_LABEL[review.targetType]?.[0] ?? "?"}
                </div>
              {/snippet}
            </Poster>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1">
                <p
                  class="min-w-0 truncate font-semibold {href
                    ? 'group-hover:text-accent transition-colors'
                    : ''}">
                  {review.target?.title ?? m.common_work()}
                </p>
                {#if off}
                  <DomainOffMark {domain} class="-my-1.5 shrink-0" />
                {/if}
              </div>
              <p class="text-dim flex flex-wrap items-center gap-x-2 text-xs">
                <span class="timecode uppercase">
                  {seasonEpisodeLabel(review) ??
                    REVIEW_TARGET_LABEL[review.targetType] ??
                    review.targetType}
                </span>
                {#if appConfig.socialEnabled}
                  <span aria-hidden="true">·</span>
                  <span>
                    {review.visibility === "PUBLIC"
                      ? m.common_public()
                      : m.common_friends()}
                  </span>
                {/if}
              </p>
              {#if review.text}
                <p class="text-dim mt-1 line-clamp-1 text-sm italic">
                  « {review.text} »
                </p>
              {/if}
            </div>
          </svelte:element>

          <span
            class="bg-accent/15 text-accent shrink-0 rounded-md px-2.5 py-1 font-mono font-bold tabular-nums">
            {formatRating(review.rating)}<span class="text-accent/60 text-xs">
              /10
            </span>
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}
