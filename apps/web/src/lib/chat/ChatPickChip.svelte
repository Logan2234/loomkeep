<script lang="ts">
  import type {
    MessageWorkDto,
    PickReelWorkDto,
  } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { workKindLabel } from "./conversation-presentation";
  import PickReel from "./PickReel.svelte";
  import type { PickDomain } from "@loomkeep/shared/contracts";
  import { scale } from "svelte/transition";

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
</script>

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
  <div class="flex flex-wrap items-center gap-2 p-1.5 [--track:var(--surface)]">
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
