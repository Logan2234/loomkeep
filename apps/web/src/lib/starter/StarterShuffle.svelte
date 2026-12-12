<script lang="ts">
  import { playShuffle } from "#lib/ui/deck-sound.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";

  let { ondone }: { ondone: () => void } = $props();

  const COUNT = 8;
  let stage = $state<HTMLElement>();

  // Cut in two, riffled together twice, then dealt up into the deck.
  $effect(() => {
    if (!stage) return;
    const backs = [...stage.children] as HTMLElement[];
    if (
      prefersReducedMotion() ||
      typeof Element.prototype.animate !== "function"
    )
      return ondone();
    let stopped = false;
    playShuffle();
    const riffle = () =>
      Promise.all(
        backs.map((back, i) => {
          const side = i % 2 ? 1 : -1;
          const stack = `${-i * 1.5}px`;
          return back.animate(
            [
              { transform: `translate(0, ${stack})` },
              {
                transform: `translate(${side * 70}px, calc(${stack} + 10px)) rotate(${side * 8}deg)`,
                offset: 0.35,
              },
              {
                transform: `translate(${side * 70}px, calc(${stack} + 10px)) rotate(${side * 8}deg)`,
                offset: 0.5,
              },
              { transform: `translate(0, ${stack})` },
            ],
            { duration: 520, delay: (i % 4) * 30, easing: "ease-in-out" },
          ).finished;
        }),
      );
    const dealUp = () =>
      Promise.all(
        backs.map(
          (back, i) =>
            back.animate(
              [
                { transform: "none", opacity: 1 },
                { transform: "translateY(-40px) scale(1.3)", opacity: 0 },
              ],
              { duration: 260, delay: i * 25, fill: "forwards" },
            ).finished,
        ),
      );
    riffle()
      .then(riffle)
      .then(dealUp)
      .then(
        () => !stopped && ondone(),
        () => !stopped && ondone(),
      );
    return () => (stopped = true);
  });
</script>

<div
  bind:this={stage}
  class="relative grid h-full place-items-center"
  aria-hidden="true">
  {#each { length: COUNT } as _, i (i)}
    <div
      class="card-back border-border absolute aspect-[2/3] w-32 rounded-2xl border-2 shadow-lg"
      style:transform={`translateY(${-i * 1.5}px)`}>
    </div>
  {/each}
</div>

<style>
  .card-back {
    background: repeating-linear-gradient(
      45deg,
      var(--color-surface-2) 0 8px,
      var(--color-surface) 8px 16px
    );
  }
</style>
