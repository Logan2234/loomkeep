<script lang="ts">
  // A home widget's panel: icon, title, an optional "see all" link, and the
  // body the widget lays out in. The header's height is fixed — sizing.ts
  // subtracts it to know the room the body has. It has no frame, but
  // keeps a padding, which HomeGrid takes back from the page gutters.
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Snippet } from "svelte";

  let {
    icon,
    title,
    href,
    linkLabel,
    tag,
    children,
  }: {
    icon: IconName;
    title: string;
    href?: string;
    linkLabel?: string;
    /** What the numbers cover — a month, a date — in the timecode voice. */
    tag?: string;
    children: Snippet;
  } = $props();
</script>

<section class="panel flex h-full flex-col bg-transparent">
  <!-- A container: a title that would be cut in a narrow block stays small. -->
  <div
    class="panel-head @container flex h-6 shrink-0 items-center justify-between gap-2 max-md:px-0">
    <h2
      class="font-display flex min-w-0 items-center gap-2 text-base leading-6 font-bold @min-[17rem]:text-xl">
      <Icon name={icon} class="text-accent h-4 w-4 shrink-0" />
      <span class="truncate">{title}</span>
      {#if tag}
        <span class="timecode text-micro shrink-0 font-normal normal-case">
          {tag}
        </span>
      {/if}
    </h2>
    {#if href}
      <a
        {href}
        aria-label={linkLabel ?? m.common_see()}
        title={linkLabel ?? m.common_see()}
        class="text-dim hover:bg-surface-2 hover:text-fg relative -mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] transition-colors duration-150 after:absolute after:-inset-1.5">
        <Icon name="chevron-right" class="h-4.5 w-4.5" />
      </a>
    {/if}
  </div>
  <div class="panel-body min-h-0 flex-1 max-md:bg-transparent max-md:p-0">
    {@render children()}
  </div>
</section>
