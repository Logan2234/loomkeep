<script lang="ts" generics="T extends string">
  import { type SelectOption } from "#lib/types/select-option.js";

  import { formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "./Icon.svelte";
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
</script>

{#snippet segment(opt: SegmentOption<T>)}
  {@const on = value === opt.value}
  <button
    type="button"
    aria-pressed={on}
    class="v2:min-h-9 v2:rounded-[9px] v2:text-sm v2:shadow-none v2:active:scale-[0.96] relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.25 text-[0.82rem] font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,transform] after:absolute after:inset-x-0 after:-inset-y-1 disabled:pointer-events-none disabled:opacity-40 {on
      ? 'v2:bg-fg v2:text-bg'
      : 'v2:text-soft'}"
    class:bg-surface={on}
    class:text-fg={on}
    class:shadow-sm={on}
    class:text-dim={!on}
    class:hover:text-fg={!on}
    disabled={opt.disabled || opt.locked}
    title={opt.locked ? undefined : opt.disabledReason}
    onclick={() => onChange(opt.value)}>
    {#if opt.icon}
      <Icon name={opt.icon} class="h-3.5 w-3.5" />
    {/if}
    {opt.label}
    {#if opt.count}
      <span
        class="bg-accent/15 text-accent rounded-full px-1.5 font-mono text-[0.7rem] {on
          ? 'v2:bg-transparent v2:text-current v2:px-0'
          : ''}">
        {formatNumber(opt.count)}
      </span>
    {/if}
  </button>
{/snippet}

<div
  role="group"
  aria-label={label}
  class="border-border bg-surface-2 v2:rounded-xl v2:border-transparent v2:bg-(--track,var(--hover)) v2:p-1 inline-flex shrink-0 gap-0.5 rounded-[9px] border p-0.75 {className}">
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
