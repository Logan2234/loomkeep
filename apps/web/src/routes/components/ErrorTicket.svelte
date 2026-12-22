<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { projector } from "#lib/ui/projector.js";

  let {
    status,
    caption,
    torn = false,
  }: { status: number; caption: string; torn?: boolean } = $props();

  // A barcode as bars of [top, height], out of 90.
  const BARS = [
    [0, 4],
    [7, 2],
    [12, 6],
    [21, 2],
    [26, 3],
    [33, 7],
    [43, 2],
    [48, 5],
    [56, 2],
    [61, 3],
    [67, 6],
    [76, 2],
    [81, 3],
    [87, 3],
  ];
</script>

<div
  role="img"
  aria-label="{m.common_error()} {status}"
  class="ticket text-btn-fg flex"
  class:torn
  {@attach projector}>
  <div class="paper pass flex flex-col items-center justify-center">
    <span class="line">{m.common_loomkeep()}</span>
    <span class="number font-display">{status}</span>
    <span class="line">{caption}</span>
  </div>
  <div class="paper stub grid place-items-center">
    <svg viewBox="0 0 40 90" preserveAspectRatio="none" fill="currentColor">
      {#each BARS as [y, height] (y)}
        <rect {y} width="40" {height} />
      {/each}
    </svg>
  </div>
</div>

<style>
  /* Sized in em, so the whole ticket shrinks with a narrow phone. */
  .ticket {
    --notch: 0.8em;
    --tooth: 0.75em;
    font-size: clamp(0.75rem, 4vw, 1.125rem);
    transform: rotate(-4deg);
    filter: drop-shadow(0 1.1em 2.4em rgb(245 184 65 / 0.22));
    transition: transform 200ms ease-out;
  }

  @media (hover: hover) {
    .ticket:hover {
      transform: rotate(-1.5deg) scale(1.02);
    }
  }

  .paper {
    height: 10.6em;
    background: radial-gradient(
        circle 9em at var(--beam-x, 20%) var(--beam-y, 0%),
        rgb(255 255 255 / 0.3),
        transparent
      )
      var(--btn);
  }

  .pass {
    width: 17em;
    border-radius: 0.9em 0 0 0.9em;
    mask:
      radial-gradient(circle var(--notch) at 100% 0, #0000 98%, #000) top / 100%
        51% no-repeat,
      radial-gradient(circle var(--notch) at 100% 100%, #0000 98%, #000)
        bottom / 100% 51% no-repeat;
  }

  .stub {
    width: 5.25em;
    border-left: 0.18em dashed rgb(26 20 6 / 0.45);
    border-radius: 0 0.9em 0.9em 0;
    mask:
      radial-gradient(circle var(--notch) at 0 0, #0000 98%, #000) top / 100%
        51% no-repeat,
      radial-gradient(circle var(--notch) at 0 100%, #0000 98%, #000) bottom /
        100% 51% no-repeat;
  }

  .stub svg {
    width: 2.1em;
    height: 6.9em;
  }

  .line {
    font-size: 0.95em;
    font-weight: 600;
  }

  .number {
    font-size: 6em;
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.04em;
  }

  /* Room for the half that falls away, which would leave a phone's screen. */
  .torn {
    padding-right: 3em;
    font-size: clamp(0.6875rem, 3.3vw, 1.125rem);
  }

  /* Both edges are the same zigzag, so the halves fit before they part. */
  .torn .pass {
    --in: calc(100% - var(--tooth));
    mask: none;
    clip-path: polygon(
      0 0,
      100% 0,
      var(--in) 9%,
      100% 18%,
      var(--in) 27%,
      100% 36%,
      var(--in) 45%,
      100% 54%,
      var(--in) 63%,
      100% 72%,
      var(--in) 81%,
      100% 90%,
      var(--in) 100%,
      0 100%
    );
  }

  .torn .stub {
    margin-left: calc(-1 * var(--tooth));
    border-left: 0;
    mask: none;
    clip-path: polygon(
      var(--tooth) 0,
      100% 0,
      100% 100%,
      0 100%,
      var(--tooth) 90%,
      0 81%,
      var(--tooth) 72%,
      0 63%,
      var(--tooth) 54%,
      0 45%,
      var(--tooth) 36%,
      0 27%,
      var(--tooth) 18%,
      0 9%
    );
    transform: translate(2em, 1.5em) rotate(17deg);
    animation: tear 450ms ease-out 300ms backwards;
  }

  @keyframes tear {
    from {
      transform: none;
    }
  }
</style>
