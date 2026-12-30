<script lang="ts" generics="T extends string">
  import { type SelectOption } from "#lib/types/select-option.js";

  import { formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "./Icon.svelte";
  import { createSlidingMark } from "./sliding-mark.svelte.js";
  import PremiumLockBadge from "../premium/PremiumLockBadge.svelte";
  import Tooltip from "./Tooltip.svelte";

  interface SegmentOption<V extends string> extends SelectOption<V> {
    icon?: IconName;

    disabled?: boolean;

    /** Native title shown on hover — ignored when `locked` (uses Tooltip instead). */
    disabledReason?: string;

    /** Premium-gated option: shows the lock badge + Tooltip instead of a native title. */
    locked?: boolean;

    /** A count pill after the label, hidden at zero. */
    count?: number;
  }

  let {
    options,
    value,
    onChange,
    label,
    class: className = "",
  }: {
    options: SegmentOption<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Accessible name for the group, when no visible label names it. */
    label?: string;
    class?: string;
  } = $props();

  let group = $state<HTMLElement | null>(null);
  const segments = $state<Record<string, HTMLButtonElement | null>>({});
  const mark = createSlidingMark(
    () => group,
    () => segments[value],
  );
</script>

{#snippet segment(opt: SegmentOption<T>)}
  {@const on = value === opt.value}
  <button
    bind:this={segments[opt.value]}
    type="button"
    aria-pressed={on}
    class="relative inline-flex min-h-9 items-center gap-1.5 rounded-[9px] px-3 py-1.25 text-sm font-semibold whitespace-nowrap shadow-none transition-[background-color,color,box-shadow,transform] after:absolute after:inset-x-0 after:-inset-y-1 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 max-[379px]:px-2 max-[339px]:px-1.5 max-[339px]:text-[0.8125rem] {on
      ? `text-bg ${mark.place ? 'bg-transparent' : 'bg-fg'}`
      : 'text-soft hover:text-fg hover:bg-fg/7'}"
    disabled={opt.disabled || opt.locked}
    title={opt.locked ? undefined : opt.disabledReason}
    onclick={() => onChange(opt.value)}>
    {#if opt.icon}
      <Icon name={opt.icon} class="h-3.5 w-3.5" />
    {/if}
    {opt.label}
    {#if opt.count}
      <span
        class="rounded-full font-mono text-[0.7rem] {on
          ? 'text-current'
          : 'bg-accent/15 text-accent px-1.5'}">
        {formatNumber(opt.count)}
      </span>
    {/if}
  </button>
{/snippet}

<div
  bind:this={group}
  role="group"
  aria-label={label}
  class="relative inline-flex shrink-0 gap-0.5 rounded-xl border border-transparent bg-(--track,var(--hover)) p-1 {className}">
  {#if mark.place}
    <span
      aria-hidden="true"
      class="bg-fg absolute top-0 left-0 rounded-[9px] {mark.animate
        ? 'transition-[translate,width,height] duration-260 ease-out'
        : ''}"
      style:width={`${mark.place.width}px`}
      style:height={`${mark.place.height}px`}
      style:translate={`${mark.place.left}px ${mark.place.top}px`}></span>
  {/if}
  {#each options as opt (opt.value)}
    {#if opt.locked}
      <Tooltip text={m.premium_locked()}>
        {@render segment(opt)}
        <PremiumLockBadge />
      </Tooltip>
    {:else}
      {@render segment(opt)}
    {/if}
  {/each}
</div>
