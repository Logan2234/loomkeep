<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Lightbox from "#lib/ui/Lightbox.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fade } from "svelte/transition";
  import { episodeSlides, videoThumbnail, type EpisodeSlide } from "./episodes";

  // The top of a V2 episode panel: its photo, melting into the panel, and the
  // other photos and videos as small pictures on it.
  let {
    images,
    videos,
    alt,
    credit,
    overlay,
  }: {
    /** Stills, the main one first. */
    images: string[];
    /** YouTube videos (trailers, clips). */
    videos: { key: string; type: string }[];
    alt: string;
    /** Where the image comes from. */
    credit: string | null;
    /** Laid over the photo, e.g. "In 3 days". */
    overlay?: string | null;
  } = $props();

  const reduced = prefersReducedMotion();
  const slides = $derived(episodeSlides(images, videos));

  let index = $state(0);
  // A new episode (or its gallery arriving) starts over at the main still.
  $effect(() => {
    void images;
    index = 0;
  });
  const current = $derived(slides[Math.min(index, slides.length - 1)]);
  const pictureOf = (slide: EpisodeSlide) =>
    slide.kind === "video" ? videoThumbnail(slide.key) : slide.src;

  let lightbox = $state<{ video: string | null; index: number } | null>(null);

  function open(slide: EpisodeSlide) {
    lightbox =
      slide.kind === "video"
        ? { video: slide.key, index: 0 }
        : { video: null, index: Math.max(0, images.indexOf(slide.src)) };
  }

  let touchStartX: number | null = null;
  function onTouchEnd(e: TouchEvent) {
    if (touchStartX === null || slides.length < 2) return;
    const delta = e.changedTouches[0].clientX - touchStartX;
    // A short tap opens the slide rather than swiping.
    if (Math.abs(delta) > 40) {
      index = (index + (delta < 0 ? 1 : -1) + slides.length) % slides.length;
    }
    touchStartX = null;
  }
</script>

<div
  class="bg-surface-2 relative aspect-16/9 shrink-0 overflow-hidden"
  role="group"
  aria-roledescription="carousel"
  aria-label={m.media_episode_gallery()}
  ontouchstart={(e) => (touchStartX = e.touches[0].clientX)}
  ontouchend={onTouchEnd}>
  {#if current}
    {#key current}
      <button
        type="button"
        class="absolute inset-0 h-full w-full"
        aria-label={current.kind === "video"
          ? m.media_episode_play_video()
          : m.common_image_large()}
        onclick={() => open(current)}
        transition:fade={{ duration: reduced ? 0 : 180 }}>
        <img
          src={pictureOf(current)}
          {alt}
          class="h-full w-full object-cover" />
        {#if current.kind === "video"}
          <span class="absolute inset-0 grid place-items-center bg-black/25">
            <span class="stage-button h-13 w-13 justify-center rounded-full">
              <Icon name="play" class="h-6 w-6" />
            </span>
          </span>
        {/if}
      </button>
    {/key}
  {:else}
    <span class="text-dim/60 absolute inset-0 grid place-items-center">
      <Icon name="tv" class="h-10 w-10" />
    </span>
  {/if}

  <span class="melt" aria-hidden="true"></span>

  {#if overlay}
    <span
      class="stage-pill pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
      {overlay}
    </span>
  {/if}

  {#if credit && current?.kind !== "video"}
    <span
      class="pointer-events-none absolute top-4 left-4 rounded-md bg-[#101116]/72 px-2 py-1 text-xs text-[#f1efe9]">
      {credit}
    </span>
  {/if}

  {#if slides.length > 1}
    <div
      class="absolute inset-x-5 bottom-3 flex [scrollbar-width:none] gap-2 overflow-x-auto p-0.5"
      data-thumbnails>
      {#each slides as slide, i (pictureOf(slide))}
        <button
          type="button"
          class="relative aspect-16/9 w-18 shrink-0 overflow-hidden rounded-lg outline-2 transition-[outline-color,opacity] duration-150 {i ===
          index
            ? 'outline-btn'
            : 'opacity-80 outline-transparent hover:opacity-100'}"
          aria-label={m.media_episode_slide({
            index: i + 1,
            count: slides.length,
          })}
          aria-current={i === index ? "true" : undefined}
          onclick={() => (index = i)}>
          <img
            src={pictureOf(slide)}
            alt=""
            loading="lazy"
            class="h-full w-full object-cover" />
          {#if slide.kind === "video"}
            <span
              class="absolute inset-0 grid place-items-center bg-black/30 text-white">
              <Icon name="play" class="h-5 w-5" />
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

{#if lightbox}
  <Lightbox
    images={images.map((src) => ({ src, alt }))}
    video={lightbox.video
      ? { videoId: lightbox.video, alt: m.media_trailer() }
      : null}
    index={lightbox.index}
    onClose={() => (lightbox = null)} />
{/if}

<style>
  .melt {
    position: absolute;
    inset: auto 0 -1px;
    height: 58%;
    background: linear-gradient(to top, var(--surface) 4%, transparent);
    pointer-events: none;
  }

  /* At the end, yet still reachable once they overflow: `justify-end` would
     cut the first ones off. */
  [data-thumbnails] > :first-child {
    margin-left: auto;
  }
</style>
