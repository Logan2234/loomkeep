<script lang="ts">
  import type {
    MessageWorkDto,
    PickReelWorkDto,
  } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { workKindLabel } from "./conversation-presentation";
  import PickReel from "./PickReel.svelte";
  import type { PickDomain } from "@loomkeep/shared/contracts";
  import { fly, scale } from "svelte/transition";

  let {
    domain,
    shared,
    work,
    reel,
    rolling = $bindable(false),
    mine,
    sharedCount,
    drawing,
    onscope,
    onreroll,
    onremove,
  }: {
    domain: PickDomain;
    shared: boolean;
    /** Null while drawing, or with nothing to draw from. */
    work: MessageWorkDto | null;
    /** Other works of the pile, rolled through before `work` shows. */
    reel: PickReelWorkDto[];
    /** True while the reel turns, before `work` shows. */
    rolling?: boolean;
    mine: number;
    sharedCount: number;
    drawing: boolean;
    onscope: (shared: boolean) => void;
    onreroll: () => void;
    onremove: () => void;
  } = $props();

  const reduced = prefersReducedMotion();

  // Fast at first, then slower and slower: about two seconds in all.
  const DELAYS = Array.from({ length: 16 }, (_, i) =>
    Math.round(40 * 1.14 ** i),
  );

  let shown = $state<PickReelWorkDto | null>(null);
  let frame = $state(0);
  // Each work slides in for as long as it stays.
  const slide = $derived({
    y: -10,
    duration: reduced ? 0 : DELAYS[Math.min(frame, DELAYS.length - 1)],
  });

  $effect(() => {
    // The V2 rolls in PickReel.
    if (isUiV2()) return;
    const drawn = work;
    if (!drawn || reel.length === 0 || reduced) {
      shown = drawn;
      rolling = false;
      return;
    }

    // The drawn work closes the cycle, so the reel lands on it as it turns.
    const cycle = [...reel, drawn];
    const offset =
      (cycle.length - 1 - (DELAYS.length % cycle.length)) % cycle.length;
    for (const { imageUrl } of reel) if (imageUrl) new Image().src = imageUrl;

    let step = 0;
    let timer: ReturnType<typeof setTimeout>;
    rolling = true;
    const turn = () => {
      shown = cycle[(step + offset) % cycle.length];
      frame = step;
      if (step === DELAYS.length) {
        rolling = false;
        return;
      }
      timer = setTimeout(turn, DELAYS[step++]);
    };
    turn();
    return () => clearTimeout(timer);
  });
</script>

{#if isUiV2()}
  <div
    transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
    class="bg-surface-2 relative mb-2 rounded-[18px] p-2 pt-3"
    style="transform-origin: bottom left;">
    <button
      type="button"
      class="btn-icon absolute top-1.5 right-1.5 z-1 h-9 w-9"
      aria-label={m.chat_pick_remove()}
      onclick={onremove}>
      <Icon name="x" class="h-4 w-4" />
    </button>
    {#if work || drawing}
      <PickReel {domain} {work} {reel} bind:rolling />
    {/if}
    <p
      class="px-3 pt-2.5 pb-1 text-center"
      aria-live={rolling ? "off" : "polite"}>
      <b
        class="font-display block truncate text-xl leading-7 font-extrabold transition-opacity duration-200 {rolling ||
        drawing
          ? 'opacity-50'
          : ''}">
        {drawing || rolling
          ? m.chat_pick_drawing()
          : (work?.title ?? m.chat_pick_nothing())}
      </b>
      {#if work && !rolling}
        <span class="text-soft text-sm">
          {work.year
            ? `${workKindLabel(work.kind)}, ${work.year}`
            : workKindLabel(work.kind)}
        </span>
      {/if}
    </p>
    <div
      class="flex flex-wrap items-center gap-2 p-1.5 [--track:var(--surface)]">
      <SegmentedControl
        label={m.chat_pick_scope()}
        class="flex-1 [&>*]:flex-1 [&>button]:justify-center"
        options={[
          {
            value: "shared",
            label: m.chat_pick_common({ count: sharedCount }),
            disabled: rolling || sharedCount === 0,
          },
          {
            value: "mine",
            label: m.chat_pick_mine({ count: mine }),
            disabled: rolling,
          },
        ]}
        value={shared ? "shared" : "mine"}
        onChange={(value) => onscope(value === "shared")} />
      <button
        type="button"
        class="group btn bg-surface gap-2 hover:bg-(--surface-2-hover) max-sm:w-full"
        disabled={drawing || rolling || !work}
        onclick={onreroll}>
        <Icon
          name="refresh"
          class="h-4.5 w-4.5 transition-transform duration-300 group-hover:rotate-90 group-active:rotate-180 motion-reduce:transition-none" />
        {m.chat_pick_reroll()}
      </button>
    </div>
  </div>
{:else}
  <!-- The draw, before it's sent: where it's drawn from, and another go. -->
  <div
    transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
    class="border-accent bg-accent/10 mb-2 flex items-center gap-2.5 rounded-xl border px-2 py-1.5 text-sm"
    style="transform-origin: bottom left;">
    {#key frame}
      <span
        in:fly={slide}
        class="w-7 shrink-0 overflow-hidden rounded-sm {drawing
          ? 'animate-pulse'
          : ''}">
        <Poster
          src={shown?.imageUrl ?? null}
          title={shown?.title ?? DOMAINS[domain].label}
          alt=""
          caption={false} />
      </span>
    {/key}
    <span class="min-w-0 flex-1">
      <span
        class="block overflow-hidden"
        aria-live={rolling ? "off" : "polite"}>
        {#key frame}
          <b
            in:fly={slide}
            class="block truncate font-semibold {rolling ? 'text-dim' : ''}">
            {drawing
              ? m.chat_pick_drawing()
              : (shown?.title ?? m.chat_pick_nothing())}
          </b>
        {/key}
      </span>
      <span
        class="bg-surface-2 mt-1 inline-flex max-w-full gap-0.5 rounded-full p-0.5"
        role="group"
        aria-label={m.chat_pick_scope()}>
        <button
          type="button"
          class="rounded-full px-2 py-0.5 text-[0.7rem] font-bold whitespace-nowrap transition-colors duration-150
          {shared ? 'text-dim' : 'bg-surface text-fg shadow-sm'}"
          aria-pressed={!shared}
          disabled={rolling}
          onclick={() => onscope(false)}>
          {m.chat_pick_scope_mine({ count: mine })}
        </button>
        <button
          type="button"
          class="rounded-full px-2 py-0.5 text-[0.7rem] font-bold whitespace-nowrap transition-colors duration-150 disabled:opacity-45
          {shared ? 'bg-surface text-fg shadow-sm' : 'text-dim'}"
          aria-pressed={shared}
          disabled={rolling || sharedCount === 0}
          onclick={() => onscope(true)}>
          {m.chat_pick_scope_shared({ count: sharedCount })}
        </button>
      </span>
    </span>
    <button
      type="button"
      class="border-border bg-surface hover:border-accent hover:text-accent shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors duration-150 disabled:opacity-45"
      disabled={drawing || rolling || !work}
      onclick={onreroll}>
      {m.chat_pick_reroll()}
    </button>
    <button
      type="button"
      class="btn-icon h-7 w-7"
      aria-label={m.chat_pick_remove()}
      onclick={onremove}>
      <Icon name="x" class="h-3.5 w-3.5" />
    </button>
  </div>
{/if}
