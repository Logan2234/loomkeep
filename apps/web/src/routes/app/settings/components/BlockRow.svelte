<script lang="ts">
  import { page } from "$app/state";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { Snippet } from "svelte";

  // One line of a block of links: what it is, what it is for, and at its end
  // whether it leaves Loomkeep, stays in it, or acts right here.
  let {
    title,
    detail,
    icon,
    mark,
    href,
    onclick,
    anchor = "",
    aside,
    note,
    class: cls = "",
  }: {
    title: string;
    detail?: string;
    icon?: IconName;
    /** A logo in the icon's place, on a tile of its own. */
    mark?: Snippet;
    /** Another site opens beside Loomkeep; a path stays in it. */
    href?: string;
    onclick?: () => void;
    /** Its id in the settings search (nav.ts). */
    anchor?: string;
    /** Before the closing icon, or in its place when the line isn't a link. */
    aside?: Snippet;
    /** Under the detail, quieter: a notice that has to be there. */
    note?: string;
    class?: string;
  } = $props();

  const external = $derived(!!href && !href.startsWith("/"));
  const tag = $derived(href ? "a" : onclick ? "button" : "div");
</script>

<div
  id={anchor || undefined}
  use:flashAnchor={{ anchor, hash: page.url.hash }}
  class="ruled-row {cls}">
  <svelte:element
    this={tag}
    {href}
    {onclick}
    role={undefined}
    type={tag === "button" ? "button" : undefined}
    target={external ? "_blank" : undefined}
    rel={external ? "noopener noreferrer" : undefined}
    class="group/row flex w-full items-center gap-4 rounded-xl px-3.5 py-3 text-left transition-colors duration-150 {tag ===
    'div'
      ? ''
      : 'hover:bg-surface-2'}">
    {#if mark}
      <span
        class="bg-surface-2 group-hover/row:bg-surface grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors duration-150">
        {@render mark()}
      </span>
    {:else if icon}
      <Icon name={icon} class="text-soft h-5.5 w-5.5 shrink-0" />
    {/if}
    <span class="min-w-0 flex-1">
      <span class="block font-semibold">{title}</span>
      {#if detail}
        <span class="text-soft block text-[15px]">{detail}</span>
      {/if}
      {#if note}
        <span class="text-dim mt-1 block text-sm">{note}</span>
      {/if}
    </span>
    {@render aside?.()}
    {#if external}
      <Icon
        name="external"
        class="text-dim h-4 w-4 shrink-0 transition-transform duration-150 group-hover/row:translate-x-0.5 group-hover/row:-translate-y-0.5 motion-reduce:transition-none" />
    {:else if tag !== "div" && !aside}
      <Icon
        name="chevron-right"
        class="text-dim h-4 w-4 shrink-0 transition-transform duration-150 group-hover/row:translate-x-0.5 motion-reduce:transition-none" />
    {/if}
  </svelte:element>
</div>
