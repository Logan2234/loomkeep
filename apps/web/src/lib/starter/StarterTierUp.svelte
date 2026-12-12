<script lang="ts">
  import { successFeedback } from "#lib/native/haptics.js";
  import { playChime } from "#lib/ui/deck-sound.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";

  let {
    cover,
    frame,
    label,
    ondone,
  }: {
    cover: string | null;
    /** The frame's classes: its colour, or the platinum foil. */
    frame: string;
    label: string;
    ondone: () => void;
  } = $props();

  const SIDES = ["top", "right", "bottom", "left"] as const;
  const ASSEMBLE_MS = 700;
  const HOLD_MS = 1300;

  $effect(() => {
    if (prefersReducedMotion()) return ondone();
    const chime = setTimeout(() => {
      playChime();
      successFeedback();
    }, ASSEMBLE_MS);
    const done = setTimeout(ondone, ASSEMBLE_MS + HOLD_MS);
    return () => {
      clearTimeout(chime);
      clearTimeout(done);
    };
  });
</script>

<!-- The last poster of the lot, its new frame flying in side by side. -->
<button
  type="button"
  class="grid h-full w-full place-items-center"
  aria-label={label}
  onclick={ondone}>
  <span class="relative block aspect-[2/3] w-40">
    <span class="bg-surface-2 absolute inset-0 overflow-hidden rounded-2xl">
      {#if cover}
        <img src={cover} alt="" class="h-full w-full object-cover" />
      {/if}
    </span>
    {#each SIDES as side, i (side)}
      <span
        aria-hidden="true"
        class="side {side} {frame} absolute"
        style:animation-delay={`${i * 90}ms`}></span>
    {/each}
    <span
      class="pill timecode absolute -bottom-3 left-1/2 rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wider text-black uppercase {frame}">
      {label}
    </span>
  </span>
</button>

<style>
  .side {
    animation: assemble 420ms cubic-bezier(0.2, 0.9, 0.3, 1.3) backwards;
  }

  .top,
  .bottom {
    left: -0.375rem;
    right: -0.375rem;
    height: 0.375rem;
  }

  .left,
  .right {
    top: -0.375rem;
    bottom: -0.375rem;
    width: 0.375rem;
  }

  .top {
    top: -0.375rem;
    border-radius: 0.5rem 0.5rem 0 0;
    --from: 0 -120px;
  }

  .bottom {
    bottom: -0.375rem;
    border-radius: 0 0 0.5rem 0.5rem;
    --from: 0 120px;
  }

  .left {
    left: -0.375rem;
    border-radius: 0.5rem 0 0 0.5rem;
    --from: -120px 0;
  }

  .right {
    right: -0.375rem;
    border-radius: 0 0.5rem 0.5rem 0;
    --from: 120px 0;
  }

  .pill {
    translate: -50% 0;
    animation: pop 380ms 700ms cubic-bezier(0.2, 0.9, 0.3, 1.6) backwards;
  }

  @keyframes assemble {
    from {
      translate: var(--from);
      opacity: 0;
    }
  }

  @keyframes pop {
    from {
      scale: 0;
    }
  }
</style>
