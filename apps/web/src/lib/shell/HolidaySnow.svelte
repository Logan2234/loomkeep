<script lang="ts">
  // Spread by hand-picked steps rather than Math.random, so the server and the
  // browser draw the same flakes.
  const flakes = Array.from({ length: 28 }, (_, i) => ({
    left: (i * 37 + 5) % 100,
    top: (i * 53 + 11) % 100,
    size: 3 + (i % 4) * 1.5,
    duration: 9 + (i % 5) * 2,
  }));
</script>

<div
  class="pointer-events-none absolute inset-0"
  aria-hidden="true"
  data-testid="holiday-snow">
  {#each flakes as flake (flake.left)}
    <span
      class="flake"
      style:left={`${flake.left}%`}
      style:--top={`${flake.top}svh`}
      style:width={`${flake.size}px`}
      style:height={`${flake.size}px`}
      style:animation-duration={`${flake.duration}s`}
      style:animation-delay={`${(-flake.duration * flake.top) / 100}s`}></span>
  {/each}
</div>

<style>
  .flake {
    position: absolute;
    top: 0;
    border-radius: 50%;
    background: var(--dim);
    opacity: 0.45;
    transform: translateY(var(--top));
    animation: flake-fall linear infinite;
  }

  @keyframes flake-fall {
    from {
      transform: translate(0, -5svh);
    }
    50% {
      transform: translate(14px, 50svh);
    }
    to {
      transform: translate(0, 105svh);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .flake {
      animation: none;
    }
  }
</style>
