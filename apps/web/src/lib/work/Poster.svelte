<script lang="ts">
  import SeasonDecor from "#lib/seasons/SeasonDecor.svelte";
  import { type Snippet } from "svelte";

  // 2:3 poster, or square for an album cover. Falls back to a deterministic gradient (stable per title) with
  // the title set in the display face, so a missing artwork still reads well.
  let {
    src = null,
    title,
    alt,
    class: cls = "",
    adult = false,
    caption = true,
    fallback,
    containerClass = "",
    draggable,
    square = false,
    seasonal = false,
  }: {
    src?: string | null;
    title: string;
    /** Accessible image alternative. Pass an empty string when nearby text names it. */
    alt?: string;
    class?: string;
    /** 18+ title — shows a small corner badge. */
    adult?: boolean;
    /** Sets the title on the fallback gradient; off for thumbnails too small to read it. */
    caption?: boolean;
    fallback?: Snippet;
    containerClass?: string;
    /** `false` for decorative posters the browser shouldn't let anyone drag out. */
    draggable?: boolean;
    /** An album cover: square rather than a poster's 2:3. */
    square?: boolean;
    /** Wears the season's decoration: the home's large posters only. */
    seasonal?: boolean;
  } = $props();

  const aspect = $derived(square ? "aspect-square" : "aspect-2/3");

  const resolvedAlt = $derived(alt ?? title);
  const hue = $derived(
    [...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7),
  );

  // Some sources (e.g. Cover Art Archive) build a URL without confirming the
  // image exists — a 404 falls back to the same gradient as a null src.
  let failed = $state(false);
  $effect(() => {
    void src;
    failed = false;
  });
</script>

<div data-work-poster class="relative {containerClass}">
  {#if src && !failed}
    <img
      {src}
      alt={resolvedAlt}
      {draggable}
      loading="lazy"
      onerror={() => (failed = true)}
      class="bg-surface-2 {aspect} w-full object-cover {cls}"
      decoding="async" />
  {:else if fallback}
    {@render fallback()}
  {:else}
    <div
      role={resolvedAlt === "" ? undefined : "img"}
      aria-label={resolvedAlt || undefined}
      aria-hidden={resolvedAlt === "" ? "true" : undefined}
      class="flex {aspect} w-full items-end p-2 {cls}"
      style="background: linear-gradient(150deg, hsl({hue} 32% 24%), hsl({(hue +
        40) %
        360} 34% 13%));">
      {#if caption}
        <span
          class="font-display line-clamp-3 text-xs leading-tight font-bold wrap-anywhere text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,.6)]">
          {title}
        </span>
      {/if}
    </div>
  {/if}
  {#if seasonal}<SeasonDecor slot="poster" />{/if}
  {#if adult}
    <span
      class="bg-danger text-btn-fg v2:text-bg absolute top-2 right-2 rounded-full px-1.5 py-0.5 text-[0.6rem] font-black shadow">
      18+
    </span>
  {/if}
</div>
