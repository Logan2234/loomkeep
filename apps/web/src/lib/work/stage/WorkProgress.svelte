<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatPercent } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Snippet } from "svelte";
  import { fly } from "svelte/transition";
  import {
    MARK_AT_END,
    marksFit,
    type ProgressFriend,
    type ProgressMark,
  } from "./work-progress";

  // How far the viewer is, in words then as one bar across the page, with the
  // friends standing on it. A work seen in one go has the words only.
  let {
    title,
    text,
    share = null,
    done = false,
    waiting = 0,
    friends = [],
    marks = [],
    marksHint,
    extra,
  }: {
    title: string;
    text?: string | null;
    /** 0 to 1; null leaves the bar out. */
    share?: number | null;
    /** Nothing left to do: green. */
    done?: boolean;
    /** The end of the bar still to come out, 0 to 1: dashed. */
    waiting?: number;
    friends?: ProgressFriend[];
    marks?: ProgressMark[];
    /** Where the marks come from, on hover. */
    marksHint?: string;
    extra?: Snippet;
  } = $props();

  const reduced = prefersReducedMotion();

  let barWidth = $state(0);
  const underMarks = $derived(!layout.compact && marksFit(marks, barWidth));

  // Filled a frame after it appears, then moving with every change.
  let filled = $state(0);
  $effect(() => {
    const goal = share ?? 0;
    const frame = requestAnimationFrame(() => (filled = goal));
    return () => cancelAnimationFrame(frame);
  });

  // The light that says "that's done", once: only when it happens here.
  let cheers = $state(0);
  let before: boolean | null = null;
  $effect(() => {
    if (before === false && done) cheers++;
    before = done;
  });
</script>

<section aria-label={m.common_progress()}>
  <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
    {#key title}
      <p
        class="font-display text-3xl leading-tight font-extrabold tracking-tight {done
          ? 'text-success'
          : ''}"
        in:fly={{ y: reduced ? 0 : 6, duration: reduced ? 0 : 200 }}>
        {title}
      </p>
    {/key}
    {#if text}<p class="text-soft">{text}</p>{/if}
  </div>

  {#if share !== null}
    <div class="relative {friends.length > 0 ? 'mt-5 mb-2' : 'mt-3.5'}">
      <div
        role="progressbar"
        aria-label={m.common_progress()}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        title={formatPercent(share * 100)}
        class="relative h-2.5 overflow-hidden rounded-full bg-(--rail)">
        {#if waiting > 0}
          <span class="waiting" style:width="{waiting * 100}%"></span>
        {/if}
        <span
          class="fill"
          class:done
          class:cheer={cheers > 0}
          style:width="{filled * 100}%"></span>
      </div>

      {#each marks as mark (mark.label)}
        <span
          class="bg-soft absolute top-0 h-2.5 w-0.5 -translate-x-1/2"
          style:left="{mark.at * 100}%"
          aria-hidden="true"></span>
      {/each}

      {#each friends as friend (friend.id)}
        <a
          href={friend.href}
          class="friend"
          style:left="{Math.min(98.5, Math.max(1.5, friend.at * 100))}%"
          data-tip={friend.label}
          data-edge={friend.at < 0.2 ? "start" : friend.at > 0.8 ? "end" : null}
          aria-label={friend.label}>
          <Avatar seed={friend.username} url={friend.avatarUrl} size={28} />
        </a>
      {/each}
    </div>
    {#if marks.length > 0}
      <!-- Under their marks where there is room, evenly spread otherwise. -->
      <div
        bind:clientWidth={barWidth}
        class="text-dim relative flex text-xs {underMarks
          ? 'mt-2.5 h-5'
          : 'mt-3.5 min-h-5 flex-wrap justify-between gap-x-3'}"
        title={marksHint}>
        {#each marks as mark (mark.label)}
          <span
            class="whitespace-nowrap {!underMarks
              ? ''
              : mark.at >= MARK_AT_END
                ? 'absolute right-0'
                : 'absolute left-(--at) -translate-x-1/2'}"
            style:--at="{mark.at * 100}%">
            {mark.label}
          </span>
        {/each}
      </div>
    {/if}
  {/if}
  {@render extra?.()}
</section>

<style>
  .fill,
  .waiting {
    position: absolute;
    inset-block: 0;
    border-radius: 999px;
  }

  .fill {
    left: 0;
    background: var(--btn);
    transition:
      width 600ms cubic-bezier(0.2, 0.8, 0.2, 1),
      background-color 500ms ease-out;
  }

  .fill.done {
    background: var(--success);
  }

  /* What isn't out yet: room kept, not something left to do. */
  .waiting {
    right: 0;
    border-radius: 0;
    background: repeating-linear-gradient(
      90deg,
      var(--bg) 0 5px,
      transparent 5px 12px
    );
  }

  .cheer {
    animation: cheer 900ms ease-out 400ms;
  }

  @keyframes cheer {
    35% {
      filter: brightness(1.35) drop-shadow(0 0 10px var(--success));
    }
  }

  .friend {
    position: absolute;
    top: 50%;
    z-index: 1;
    border-radius: 8px;
    box-shadow: 0 0 0 3px var(--bg);
    transform: translate(-50%, -50%);
    transition:
      left 700ms cubic-bezier(0.2, 0.8, 0.2, 1),
      transform 150ms ease-out;
  }

  .friend:hover,
  .friend:focus-visible {
    z-index: 2;
    transform: translate(-50%, calc(-50% - 2px));
  }

  /* The friend's name and place, above the face. */
  .friend::after {
    content: attr(data-tip);
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translate(-50%, 3px);
    padding: 4px 9px;
    border-radius: 8px;
    background: var(--fg);
    color: var(--bg);
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition:
      opacity 150ms,
      transform 150ms;
  }

  .friend[data-edge="start"]::after {
    left: 0;
    transform: translate(0, 3px);
  }

  .friend[data-edge="end"]::after {
    right: 0;
    left: auto;
    transform: translate(0, 3px);
  }

  .friend:hover::after,
  .friend:focus-visible::after {
    opacity: 1;
    transform: translate(-50%, 0);
  }

  .friend[data-edge]:hover::after,
  .friend[data-edge]:focus-visible::after {
    transform: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .friend,
    .fill {
      transition: none;
    }

    .cheer {
      animation: none;
    }
  }
</style>
