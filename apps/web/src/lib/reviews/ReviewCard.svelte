<script lang="ts">
  import type { ReviewDto } from "#lib/api/generated/contracts.js";
  import { formatRating } from "#lib/ui/format.js";
  import { page } from "$app/state";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { flashAnchor, isFlashTarget } from "#lib/shell/flash-anchor.js";
  import { TextClamp } from "#lib/ui/text-clamp.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { ratingWord } from "#lib/reviews/rating-words.js";
  import {
    SpoilerSensitivity,
    type ReviewVoteValue,
  } from "@loomkeep/shared/enums";
  import { levelProgress, profilePath } from "@loomkeep/shared/rules";
  import { untrack, type Snippet } from "svelte";
  import Avatar from "../ui/Avatar.svelte";
  import Dropdown from "../ui/Dropdown.svelte";
  import Icon from "../ui/Icon.svelte";
  import RelativeTime from "../ui/RelativeTime.svelte";

  // One review on a work's detail page. The viewer's own review swaps the
  // author footer for its audience + an edit action; everyone else's gets
  // votes and the report menu. Replies are deliberately absent — a review is
  // a verdict, not a conversation (comments cover that).
  let {
    review,
    mine = false,
    voting = false,
    votesLocked = false,
    onEdit,
    onVote,
    onReport,
  }: {
    review: ReviewDto;
    mine?: boolean;
    /** This card's vote is the one in flight. */
    voting?: boolean;
    /** Another card's vote is in flight — votes go one at a time. */
    votesLocked?: boolean;
    onEdit?: () => void;
    onVote?: (value: ReviewVoteValue) => void;
    onReport?: () => void;
  } = $props();

  const anchor = $derived(`review-${review.id}`);
  const clamp = new TextClamp(() => review.text, {
    lines: () => 2,
    // Opened from a message's "Lire la critique entière".
    unfold: untrack(() => isFlashTarget(anchor, page.url.hash)),
  });
  // The viewer wrote it, so there's nothing to hide from them. AUTO and
  // ALWAYS_HIDDEN read the same here — reviews have no per-item "already
  // finished this" signal the way episodes/seasons do (see CommentsPanel's
  // revealSpoilersByDefault), so only an explicit ALWAYS_REVEALED changes
  // anything.
  let revealed = $state(false);
  const spoilerApplies = $derived(
    review.spoilerTag &&
      !mine &&
      auth.user?.spoilerSensitivity !== SpoilerSensitivity.ALWAYS_REVEALED,
  );
  const masked = $derived(spoilerApplies && !revealed);

  const xp = $derived(review.author?.xp);
  const level = $derived(
    xp === undefined || xp === null ? null : levelProgress(xp).level,
  );
</script>

{#snippet text()}
  {#if review.text}
    <div class="relative overflow-hidden rounded-lg">
      <p
        bind:this={clamp.el}
        class="spoiler-text overflow-hidden text-sm leading-relaxed wrap-break-word"
        class:line-clamp-2={!clamp.expanded}
        class:masked
        aria-hidden={masked}>
        {review.text}
      </p>
      {#if spoilerApplies}
        <button
          type="button"
          class="veil group"
          class:gone={!masked}
          tabindex={masked ? 0 : -1}
          aria-hidden={!masked}
          onclick={() => (revealed = true)}>
          <span
            class="border-border bg-surface text-dim group-hover:border-accent group-hover:text-fg inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-sm transition-[color,border-color,transform] group-hover:scale-[1.04] group-active:scale-[0.97]">
            <Icon name="eye" class="h-3.5 w-3.5" />
            {m.reviews_reveal_spoiler()}
          </span>
        </button>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet reportMenu()}
  {#if onReport}
    <Dropdown placement="bottom-end" class="min-w-40">
      {#snippet trigger({ open, toggle, onkeydown })}
        <button
          type="button"
          class="btn-icon"
          aria-label={m.common_more_actions()}
          aria-haspopup="menu"
          aria-expanded={open}
          {onkeydown}
          onclick={toggle}>
          <Icon name="dots-horizontal" class="h-4 w-4" />
        </button>
      {/snippet}
      {#snippet children({ close })}
        <button
          role="menuitem"
          class="menu-item menu-item-danger"
          onclick={() => {
            close();
            onReport();
          }}>
          <Icon name="flag" class="h-4 w-4" />
          {m.common_report()}
        </button>
      {/snippet}
    </Dropdown>
  {/if}
{/snippet}

{#snippet vote(value: ReviewVoteValue, label: string, children: Snippet)}
  <button
    type="button"
    class="hover:text-accent relative inline-flex items-center gap-1 transition-colors after:absolute after:-inset-x-2 after:-inset-y-2.5 active:scale-95 disabled:pointer-events-none"
    class:opacity-40={voting}
    class:text-accent={review.myVote === value}
    aria-label={label}
    title={label}
    aria-pressed={review.myVote === value}
    disabled={voting || votesLocked}
    onclick={() => onVote?.(value)}>
    {@render children()}
  </button>
{/snippet}

{#snippet byline(name: string, italic = false)}
  <span class="block truncate font-semibold" class:italic>{name}</span>
{/snippet}

<!-- As on one's own reviews page: who, what they say, the rating large. -->
<article
  id={anchor}
  use:flashAnchor={{ anchor, hash: page.url.hash }}
  class="py-4 first:pt-1">
  <div class="mb-2.5 flex items-center gap-3">
    {#if mine}
      <Avatar
        seed={auth.user?.username ?? ""}
        url={auth.user?.avatarUrl}
        size={38} />
    {:else if !review.author}
      <Avatar seed="utilisateur-supprime" size={38} />
    {:else if review.author.anonymized}
      <Avatar seed={review.author.displayName} size={38} />
    {:else}
      <a href={profilePath(review.author.username)} tabindex="-1">
        <Avatar
          seed={review.author.username}
          url={review.author.avatarUrl}
          size={38} />
      </a>
    {/if}
    <div class="min-w-0 flex-1">
      {#if mine}
        {@render byline(m.reviews_mine_title())}
      {:else if !review.author}
        {@render byline(m.common_deleted_user(), true)}
      {:else if review.author.anonymized}
        {@render byline(review.author.displayName)}
      {:else}
        <a
          href={profilePath(review.author.username)}
          class="block hover:underline">
          {@render byline(review.author.displayName)}
        </a>
      {/if}
      <p class="text-soft truncate text-sm">
        <RelativeTime
          iso={review.updatedAt} />{#if mine && appConfig.socialEnabled},
          {(review.visibility === "PUBLIC"
            ? m.common_public()
            : m.common_friends()
          ).toLowerCase()}{:else if appConfig.gamificationEnabled && level !== null && !review.author?.anonymized},
          {m
            .gamification_level({ level })
            .toLowerCase()}{/if}{#if review.spoilerTag && mine},
          {m.reviews_spoiler_tag().toLowerCase()}{/if}
      </p>
    </div>
    <span
      class="font-display text-accent text-2xl font-extrabold"
      title={ratingWord(review.rating)}>
      {formatRating(review.rating)}
    </span>
  </div>

  {@render text()}

  <div
    class="text-soft mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm font-semibold empty:hidden">
    {#if clamp.overflowing || clamp.expanded}
      <button
        type="button"
        class="link-accent"
        aria-expanded={clamp.expanded}
        onclick={clamp.toggle}>
        {clamp.expanded ? m.reviews_read_less() : m.reviews_read_more()}
      </button>
    {/if}
    {#if mine}
      {#if onEdit}
        <button
          type="button"
          class="hover:text-fg transition-colors"
          onclick={onEdit}>
          {m.common_edit()}
        </button>
      {/if}
      {#if appConfig.socialEnabled && review.voteScore !== 0}
        <span
          class="text-dim font-normal"
          title={m.reviews_section_vote_score_label()}>
          {m.reviews_useful_score({ score: review.voteScore })}
        </span>
      {/if}
    {:else}
      {#if onVote}
        {#snippet up()}
          <Icon name="chevron-up" class="h-4.5 w-4.5" />
          <span aria-hidden="true">
            {m.reviews_useful_score({ score: review.voteScore })}
          </span>
        {/snippet}
        {#snippet down()}
          <Icon name="chevron-down" class="h-4.5 w-4.5" />
        {/snippet}
        {@render vote("UP", m.reviews_section_vote_up(), up)}
        {@render vote("DOWN", m.reviews_section_vote_down(), down)}
      {/if}
      <span class="-my-2 ml-auto">{@render reportMenu()}</span>
    {/if}
  </div>
</article>

<style>
  /* The reveal eases the blur out rather than snapping it off, so the text
     "comes into focus" — the one deliberate motion in the card. */
  .spoiler-text {
    transition: filter 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  .spoiler-text.masked {
    filter: blur(6px);
    user-select: none;
  }

  .veil {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    width: 100%;
    cursor: pointer;
    background: color-mix(in srgb, var(--surface) 35%, transparent);
    transition:
      opacity 0.25s ease-out,
      background-color 0.2s,
      visibility 0s linear 0s;
  }

  @media (hover: hover) {
    .veil:hover {
      background: color-mix(in srgb, var(--surface) 15%, transparent);
    }
  }

  .veil.gone {
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.25s ease-out,
      visibility 0s linear 0.25s;
  }
</style>
