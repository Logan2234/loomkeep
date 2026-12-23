<script lang="ts">
  let { count = 28 }: { count?: number } = $props();

  // Spread by hand-picked steps rather than Math.random, so the server and the
  // browser draw the same flakes.
  const flakes = $derived(
    Array.from({ length: count }, (_, i) => ({
      left: (i * 37.3 + 5) % 100,
      top: (i * 53.9 + 11) % 100,
      size: 3 + (i % 4) * 1.5,
      duration: 9 + (i % 5) * 2,
    })),
  );
</script>

<div
  class="sky pointer-events-none absolute inset-0 overflow-hidden"
  aria-hidden="true"
  data-testid="snowfall">
  {#each flakes as flake (flake.left)}
    <span
      class="flake"
      style:left={`${flake.left}%`}
      style:--top={`${flake.top}cqh`}
      style:width={`${flake.size}px`}
      style:height={`${flake.size}px`}
      style:animation-duration={`${flake.duration}s`}
      style:animation-delay={`${(-flake.duration * flake.top) / 100}s`}></span>
  {/each}
</div>

<style>
  .sky {
    container-type: size;
  }

  .flake {
    position: absolute;
    top: 0;
    border-radius: 50%;
    background: var(--flake, var(--dim));
    opacity: 0.45;
    transform: translateY(var(--top));
    animation: flake-fall linear infinite;
  }

  :global(.dark) .flake {
    background: #fff;
    opacity: 0.6;
  }

  @keyframes flake-fall {
    from {
      transform: translate(0, -5cqh);
    }
    50% {
      transform: translate(14px, 50cqh);
    }
    to {
      transform: translate(0, 105cqh);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .flake {
      animation: none;
    }
  }
</style>
