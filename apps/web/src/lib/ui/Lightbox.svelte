<script lang="ts">
  import LightboxFrame from "#lib/ui/LightboxFrame.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { cubicOut } from "svelte/easing";
  import { fly, scale } from "svelte/transition";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "./Icon.svelte";

  let {
    images,
    video = null,
    index = $bindable(0),
    onClose,
  }: {
    images: { src: string; alt: string }[];
    video?: { videoId: string; alt: string } | null;
    index?: number;
    onClose: () => void;
  } = $props();

  const totalCount = $derived(images.length + (video ? 1 : 0));
  const hasMultiple = $derived(totalCount > 1);
  const isVideoSlide = $derived(video !== null && index === 0);
  const currentImage = $derived(images[video ? index - 1 : index]);
  let touchStartX = $state<number | null>(null);
  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  // Which way the slides move: the next one comes in from the right.
  let direction = $state(1);

  function next() {
    direction = 1;
    index = (index + 1) % totalCount;
  }

  function prev() {
    direction = -1;
    index = (index - 1 + totalCount) % totalCount;
  }

  function goTo(i: number) {
    direction = i >= index ? 1 : -1;
    index = i;
  }

  const SLIDE_PX = 48;

  function onKeydown(e: KeyboardEvent) {
    if (hasMultiple && e.key === "ArrowRight") next();
    else if (hasMultiple && e.key === "ArrowLeft") prev();
  }

  function onTouchStart(e: TouchEvent) {
    touchStartX = e.touches[0].clientX;
  }

  function onTouchEnd(e: TouchEvent) {
    if (touchStartX === null || !hasMultiple) return;
    const delta = e.changedTouches[0].clientX - touchStartX;
    // A short tap shouldn't trigger a swipe.
    if (Math.abs(delta) > 40) {
      if (delta < 0) next();
      else prev();
    }
    touchStartX = null;
  }

  /** Keeps the current thumbnail in sight in a strip wider than the screen. */
  function inSight(node: HTMLElement, current: boolean) {
    const reveal = (isCurrent: boolean) => {
      if (!isCurrent) return;
      const strip = node.parentElement!;
      strip.scrollTo({
        left: node.offsetLeft - (strip.clientWidth - node.clientWidth) / 2,
        behavior: reduced ? "auto" : "smooth",
      });
    };
    reveal(current);
    return { update: reveal };
  }

  const slideLabel = (i: number) =>
    video && i === 0
      ? m.media_trailer()
      : m.common_image_number({ index: i + 1 - (video ? 1 : 0) });
</script>

<LightboxFrame
  label={isVideoSlide ? m.media_trailer() : m.common_image_large()}
  {onClose}
  onkeydown={onKeydown}
  ontouchstart={onTouchStart}
  ontouchend={onTouchEnd}>
  {#if hasMultiple}
    <button
      type="button"
      class="absolute left-2 z-20 rounded-full bg-black/40 p-2 text-white transition-colors hover:bg-black/60 sm:left-4"
      aria-label={m.common_image_previous()}
      onclick={prev}>
      <Icon name="chevron-left" class="h-6 w-6" />
    </button>
    <button
      type="button"
      class="absolute right-2 z-20 rounded-full bg-black/40 p-2 text-white transition-colors hover:bg-black/60 sm:right-4"
      aria-label={m.common_image_next()}
      onclick={next}>
      <Icon name="chevron-right" class="h-6 w-6" />
    </button>
  {/if}

  <div
    class="relative z-10 grid place-items-center"
    in:scale={{ start: 0.96, duration: reduced ? 0 : 180 }}
    out:scale={{ start: 0.96, duration: reduced ? 0 : 140 }}>
    <!-- Both slides share one grid cell while they swap, so the outgoing one
         slides away under the incoming one instead of pushing it aside. -->
    {#key index}
      <div
        class="[grid-area:1/1]"
        in:fly={{
          x: reduced ? 0 : direction * SLIDE_PX,
          duration: reduced ? 0 : 220,
          easing: cubicOut,
        }}
        out:fly={{
          x: reduced ? 0 : -direction * SLIDE_PX,
          duration: reduced ? 0 : 160,
        }}>
        {#if isVideoSlide && video}
          <!-- `relative`: an absolutely positioned element (like the backdrop
         close-button below) always paints above a static one regardless of
         DOM order, so without this the invisible backdrop button would sit
         on top of the video and swallow every click meant for the player. -->
          <div class="relative aspect-video w-[92vw] max-w-3xl">
            <iframe
              class="h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${video.videoId}?autoplay=1`}
              title={video.alt}
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen>
            </iframe>
          </div>
        {:else}
          <button
            type="button"
            class="relative cursor-zoom-out"
            aria-label={m.common_image_reduce()}
            onclick={onClose}>
            <img
              src={currentImage.src}
              alt={currentImage.alt}
              class="pointer-events-none max-w-[92vw] object-contain {v2 &&
              hasMultiple
                ? 'max-h-[calc(100dvh-13rem)] rounded-xl'
                : 'max-h-[88dvh]'}" />
          </button>
        {/if}
      </div>
    {/key}
  </div>

  {#if v2 && (hasMultiple || !isVideoSlide)}
    <div
      class="absolute top-4 left-5 z-20 flex h-9 items-center font-semibold text-white">
      {#if hasMultiple}
        <span aria-live="polite">
          {m.common_image_position({ index: index + 1, total: totalCount })}
        </span>
      {/if}
    </div>
    {#if !isVideoSlide}
      <a
        href={currentImage.src}
        target="_blank"
        rel="noreferrer"
        class="absolute top-4 right-16 z-20 rounded-full bg-black/40 p-2 text-white transition-colors hover:bg-black/60"
        aria-label={m.common_image_open()}
        title={m.common_image_open()}>
        <Icon name="external" class="h-5 w-5" />
      </a>
    {/if}
  {/if}

  {#if hasMultiple && v2}
    <!-- Dragging the strip scrolls it; it must not turn the page as well. -->
    <div
      class="no-scrollbar absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit max-w-full gap-2 overflow-x-auto px-4 py-2"
      role="presentation"
      ontouchstart={(e) => e.stopPropagation()}
      ontouchend={(e) => e.stopPropagation()}>
      {#each Array(totalCount) as _, i (i)}
        {@const image = images[video ? i - 1 : i]}
        <button
          type="button"
          use:inSight={i === index}
          aria-label={slideLabel(i)}
          aria-current={i === index}
          onclick={() => goTo(i)}
          class="grid h-15 w-11 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-white/15 text-white transition-[opacity,scale,box-shadow] duration-200 {i ===
          index
            ? 'scale-108 shadow-[0_0_0_2.5px_#000,0_0_0_4.5px_var(--accent)]'
            : 'opacity-50 hover:opacity-85'}">
          {#if image}
            <img
              src={image.src}
              alt=""
              loading="lazy"
              class="h-full w-full object-cover" />
          {:else}
            <Icon name="play" class="h-5 w-5" />
          {/if}
        </button>
      {/each}
    </div>
  {:else if hasMultiple}
    <div class="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 gap-1.5">
      {#each Array(totalCount) as _, i (i)}
        <button
          type="button"
          aria-label={slideLabel(i)}
          aria-current={i === index}
          onclick={() => goTo(i)}
          class="h-1.5 w-1.5 rounded-full transition-colors {i === index
            ? 'bg-white'
            : 'bg-white/40 hover:bg-white/70'}">
        </button>
      {/each}
    </div>
  {/if}
</LightboxFrame>
