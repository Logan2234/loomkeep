<script lang="ts">
  import { prefersReducedMotion } from "#lib/ui/motion.js";

  // Lies on the poster's top edge until a mouse first comes over it, then
  // crumbles to powder. Once down it stays down: snow never climbs back.
  let state = $state<"lying" | "falling" | "gone">("lying");

  const GRAINS = Array.from({ length: 34 }, (_, i) => ({
    left: (i * 61.8 + 4) % 100,
    size: 1.5 + ((i * 7) % 5) * 0.6,
    drift: ((i * 29) % 17) - 8,
    drop: 30 + ((i * 43) % 60),
    duration: 700 + ((i * 131) % 500),
    delay: (i * 47) % 260,
  }));
  const ALL_DOWN_MS = 1500;

  function crumbleOnHover(node: HTMLElement) {
    const poster = node.parentElement;
    let timer: ReturnType<typeof setTimeout>;

    const crumble = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || prefersReducedMotion()) return;
      if (state !== "lying") return;
      state = "falling";
      timer = setTimeout(() => (state = "gone"), ALL_DOWN_MS);
    };

    poster?.addEventListener("pointerenter", crumble);
    return () => {
      poster?.removeEventListener("pointerenter", crumble);
      clearTimeout(timer);
    };
  }
</script>

<div
  {@attach crumbleOnHover}
  class="snow pointer-events-none absolute inset-0 overflow-hidden"
  aria-hidden="true"
  data-testid="poster-snow"
  data-state={state}>
  {#if state !== "gone"}
    <svg
      viewBox="0 0 100 12"
      preserveAspectRatio="none"
      class="drift"
      class:crumbling={state === "falling"}>
      <path
        d="M0 0H100V7C97 7 96 10 92 10S86 7 82 7 76 11 71 11 65 8 61 8 56 11 51 11 46 6 41 6 35 9 31 9 25 7 21 8 15 12 10 11 4 8 0 8Z" />
    </svg>
  {/if}
  {#if state === "falling"}
    {#each GRAINS as grain (grain.left)}
      <span
        class="grain"
        style:left={`${grain.left}%`}
        style:width={`${grain.size}px`}
        style:height={`${grain.size}px`}
        style:--drift={`${grain.drift}px`}
        style:--drop={`${grain.drop}cqh`}
        style:animation-duration={`${grain.duration}ms`}
        style:animation-delay={`${grain.delay}ms`}></span>
    {/each}
  {/if}
</div>

<style>
  .snow {
    /* Bluish on the light theme, whose blocks are white already. */
    --snow: #dce8f2;
    container-type: size;
  }

  :global(.dark) .snow {
    --snow: #fff;
  }

  .drift {
    display: block;
    width: 100%;
    height: 7cqh;
    fill: var(--snow);
  }

  /* Fades where it lies: shrinking would look like climbing back. */
  .crumbling {
    animation: crumble 420ms ease-in forwards;
  }

  .grain {
    position: absolute;
    top: 4cqh;
    border-radius: 50%;
    background: var(--snow);
    opacity: 0;
    animation: powder cubic-bezier(0.45, 0.05, 0.85, 0.6) both;
  }

  @keyframes crumble {
    to {
      opacity: 0;
    }
  }

  @keyframes powder {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    12% {
      opacity: 0.95;
    }
    60% {
      opacity: 0.8;
    }
    100% {
      opacity: 0;
      transform: translate(var(--drift), var(--drop));
    }
  }
</style>
