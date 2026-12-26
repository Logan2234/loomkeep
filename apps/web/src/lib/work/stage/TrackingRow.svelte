<script lang="ts">
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  // One piece of what the viewer keeps about a work, changed by pressing it.
  let {
    icon,
    title,
    detail,
    quiet = false,
    chevron = true,
    iconClass = "text-dim",
    class: cls = "",
    ...rest
  }: HTMLButtonAttributes & {
    icon: IconName;
    title: string;
    detail?: string | null;
    /** Nothing is filled in yet: an invitation rather than a fact. */
    quiet?: boolean;
    chevron?: boolean;
    iconClass?: string;
  } = $props();
</script>

<button
  type="button"
  class="group/row hover:bg-surface-2 aria-expanded:bg-surface-2 flex min-h-12.5 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 {cls}"
  {...rest}>
  <Icon name={icon} class="h-5 w-5 shrink-0 {iconClass}" />
  <span class="min-w-0 flex-1">
    <span
      class="block truncate {quiet
        ? 'text-soft group-hover/row:text-fg transition-colors duration-150'
        : 'font-semibold'}">
      {title}
    </span>
    {#if detail}
      <span class="text-soft block truncate text-sm">{detail}</span>
    {/if}
  </span>
  {#if chevron}
    <Icon
      name="chevron-right"
      class="text-dim h-4 w-4 shrink-0 transition-transform duration-150 group-hover/row:translate-x-0.5 group-aria-expanded/row:rotate-90 motion-reduce:transition-none" />
  {/if}
</button>
