<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Poster from "#lib/work/Poster.svelte";
  import type { Snippet } from "svelte";
  import StageBack from "./StageBack.svelte";

  // The top of a work's page: its artwork behind everything, the
  // menu included, its poster in its own light, and what to do next. Scrolled
  // past, the title and the actions come back in a thin bar.
  let {
    title,
    backdropUrl,
    coverUrl,
    square = false,
    logo = false,
    glowUrl = coverUrl,
    done = false,
    gleams = 0,
    backHref,
    backLabel,
    summary,
    passed = $bindable(false),
    art,
    onEnlargeCover,
    pills,
    children,
    actions,
  }: {
    title: string;
    backdropUrl: string | null;
    coverUrl: string | null;
    /** An album cover: square rather than a poster's 2:3. */
    square?: boolean;
    /** A studio's logo: drawn whole on white, whatever the theme. */
    logo?: boolean;
    /** The colours behind the header when there is no backdrop. */
    glowUrl?: string | null;
    /** Nothing left to do with the work: its light turns green. */
    done?: boolean;
    /** Counts the rewards given here: the poster gleams at each one. */
    gleams?: number;
    backHref: string;
    backLabel: string;
    /** Under the title in the bar, e.g. "Watching, 18 of 46 watched". */
    summary?: string;
    /** The header's own buttons are off screen. */
    passed?: boolean;
    /** What stands for the cover, a list's covers say. */
    art?: Snippet;
    onEnlargeCover?: () => void;
    pills: Snippet;
    /** Under the title: tagline, meta, ratings. */
    children?: Snippet;
    /** Drawn twice: under the title, and as icons in the bar. */
    actions?: Snippet<[{ bar: boolean }]>;
  } = $props();

  // Films, series and games open on their backdrop on a phone, their poster
  // small beside the title; a book or an album only has its cover, so it is
  // the picture.
  const besideTitle = $derived(layout.compact && backdropUrl !== null);
  const titleSize = $derived(
    title.length <= 16
      ? "text-4xl md:text-7xl"
      : title.length <= 30
        ? "text-4xl md:text-6xl"
        : "text-3xl md:text-5xl",
  );

  let actionsRow = $state<HTMLElement>();
  $effect(() => {
    const row = actionsRow;
    if (!row) return;
    const observer = new IntersectionObserver(([entry]) => {
      passed = !entry.isIntersecting && entry.boundingClientRect.top < 0;
    });
    observer.observe(row);
    return () => observer.disconnect();
  });
</script>

{#snippet poster(src: string | null)}
  {@const enlarge = src ? onEnlargeCover : undefined}
  <svelte:element
    this={enlarge ? "button" : "div"}
    type={enlarge ? "button" : undefined}
    class="stage-poster group/poster {besideTitle
      ? 'w-22'
      : square
        ? 'w-56 md:w-57.5'
        : 'w-40 md:w-47.5'}"
    class:done
    class:centred={!besideTitle}
    class:enlarges={!!enlarge}
    aria-label={enlarge ? m.media_enlarge_poster() : undefined}
    onclick={enlarge}
    data-detail-poster={enlarge ? "" : undefined}
    data-detail-portrait={enlarge ? undefined : ""}>
    {#if src}
      <img src={logo ? glowUrl : src} alt="" aria-hidden="true" class="halo" />
    {/if}
    <span class="halo-done" aria-hidden="true"></span>
    <span
      class="relative block overflow-hidden rounded-xl {square
        ? 'aspect-square'
        : ''}">
      {#if logo}
        <img
          {src}
          alt=""
          class="aspect-square w-full bg-white object-contain p-[13%]" />
      {:else}
        <Poster {src} {title} alt="" caption={false} {square} />
      {/if}
      {#key gleams}
        {#if gleams > 0}<span class="gleam" aria-hidden="true"></span>{/if}
      {/key}
    </span>
  </svelte:element>
{/snippet}

<div class="pointer-events-none sticky top-[env(safe-area-inset-top)] z-20 h-0">
  <div
    data-action-bar
    class="bg-bg/95 border-border h-16 border-b backdrop-blur transition-[translate,opacity,visibility] duration-200 ease-out motion-reduce:transition-none {passed
      ? 'pointer-events-auto'
      : 'invisible -translate-y-3 opacity-0'}">
    <div
      class="mx-auto flex h-full max-w-6xl items-center gap-3 px-5 md:pr-20 md:pl-8">
      {#if coverUrl || (layout.compact && !art)}
        <span
          class="w-8 shrink-0 overflow-hidden rounded-md {square ? 'w-10' : ''}"
          aria-hidden="true">
          <Poster src={coverUrl} {title} alt="" caption={false} {square} />
        </span>
      {/if}
      <div class="min-w-0 flex-1">
        <p class="font-display truncate leading-tight font-bold">{title}</p>
        {#if summary}
          <p class="text-dim truncate text-xs">{summary}</p>
        {/if}
      </div>
      {@render actions?.({ bar: true })}
    </div>
  </div>
</div>

<header class="relative">
  <div class="stage-art" aria-hidden="true">
    {#if backdropUrl}
      <img src={backdropUrl} alt="" class="object-[50%_25%]" />
    {:else if glowUrl}
      <img src={glowUrl} alt="" class="scale-125 blur-3xl saturate-150" />
    {/if}
  </div>

  <div
    class="mx-auto flex max-w-6xl flex-col px-5 pt-4 md:px-8 md:pt-6 {backdropUrl
      ? 'min-h-[30rem] md:min-h-[min(33rem,72svh)]'
      : ''}">
    <StageBack href={backHref} label={backLabel} />

    <div
      class="flex flex-1 flex-col {backdropUrl
        ? 'mt-22 md:mt-6'
        : 'mt-6 md:mt-9'} justify-end gap-6 md:flex-row md:flex-wrap md:content-end md:items-end md:justify-start md:gap-9">
      {#if art}
        {@render art()}
      {:else if (coverUrl || (square && !logo)) && !besideTitle}
        {@render poster(coverUrl)}
      {/if}

      <!-- Under the picture where less than its basis is left beside it: a list's
           covers on a tablet, any poster next to a pinned sidebar. -->
      <div class="min-w-0 md:flex-1 md:basis-72">
        <div class="flex items-end gap-4">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              {@render pills()}
            </div>
            <h1
              class="font-display mt-2.5 leading-[1.04] font-extrabold tracking-tight text-balance break-words {titleSize}">
              {title}
            </h1>
          </div>
          {#if coverUrl && besideTitle}
            {@render poster(coverUrl)}
          {/if}
        </div>
        <!-- Over the light the poster throws. -->
        <div class="relative">{@render children?.()}</div>
        <div bind:this={actionsRow} class={actions ? "mt-5" : ""}>
          {@render actions?.({ bar: false })}
        </div>
      </div>
    </div>
  </div>
</header>

<style>
  /* The artwork reaches the window's left edge, under the menu, whatever the
     menu's width: the header ends where the window does. It fades into the
     page instead of being covered, so both themes use the same picture. */
  .stage-art {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: calc(100% - 100vw);
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    mask-image:
      linear-gradient(to bottom, #000 38%, transparent 97%),
      linear-gradient(to right, transparent, #000 34%);
    mask-composite: intersect;
  }

  .stage-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* Under the text, a veil of the page's own colour. */
  .stage-art::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--bg) 92%, transparent) 12%,
      color-mix(in srgb, var(--bg) 66%, transparent) 52%,
      transparent 88%
    );
  }

  @media (width < 48rem) {
    .stage-art {
      bottom: auto;
      height: 24rem;
      mask-image: linear-gradient(to bottom, #000 52%, transparent 100%);
      mask-composite: add;
    }

    /* The first lines of text sit on the picture, the rest on the page. */
    .stage-art::after {
      background: linear-gradient(
        to top,
        var(--bg) 4%,
        color-mix(in srgb, var(--bg) 70%, transparent) 46%,
        transparent 78%
      );
    }
  }

  .stage-poster {
    position: relative;
    flex-shrink: 0;
    isolation: isolate;
    border-radius: 12px;
    transition: transform 200ms ease-out;
  }

  .enlarges {
    cursor: zoom-in;
  }

  .enlarges:active {
    transform: scale(0.98);
  }

  @media (width < 48rem) {
    .stage-poster.centred {
      margin-inline: auto;
    }
  }

  /* The poster's own colours, thrown around it. */
  .halo,
  .halo-done {
    position: absolute;
    inset: 0;
    z-index: -1;
    width: 100%;
    height: 100%;
    border-radius: 12px;
    transition: opacity 700ms ease-out;
  }

  .halo {
    transform: scale(1.05);
    filter: blur(26px) saturate(1.5);
    opacity: 0.75;
  }

  .halo-done {
    box-shadow: 0 0 60px 8px color-mix(in srgb, var(--success) 60%, transparent);
    opacity: 0;
  }

  .done .halo {
    opacity: 0.2;
  }

  .done .halo-done {
    opacity: 1;
  }

  :global(html:not(.dark)) .halo {
    opacity: 0.45;
  }

  .gleam {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      105deg,
      transparent 35%,
      rgb(255 255 255 / 0.55) 50%,
      transparent 65%
    );
    animation: gleam 900ms ease-out both;
  }

  @keyframes gleam {
    from {
      transform: translateX(-110%);
    }
    to {
      transform: translateX(110%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .gleam {
      display: none;
    }

    .stage-poster {
      transition: none;
    }
  }
</style>
