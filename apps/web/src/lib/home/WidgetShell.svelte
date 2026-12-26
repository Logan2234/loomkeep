<script lang="ts">
  // A home widget's panel (a card, an inset group on a phone): icon, title, an optional "see all" link, and the
  // body the widget lays out in. The header's height is fixed — sizing.ts
  // subtracts it to know the room the body has. The V2 draws no frame around
  // it but keeps its padding, which HomeGrid takes back from the page gutters.
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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

<section class="panel v2:bg-transparent flex h-full flex-col">
  <!-- A container: a title that would be cut in a narrow block stays small. -->
  <div
    class="panel-head max-md:v2:px-0 @container flex h-6 shrink-0 items-center justify-between gap-2">
    <h2
      class="font-display v2:@min-[17rem]:text-xl v2:leading-6 flex min-w-0 items-center gap-2 text-base font-bold">
      <Icon name={icon} class="text-accent h-4 w-4 shrink-0" />
      <span class="truncate">{title}</span>
      {#if tag}
        <span
          class="timecode text-micro v2:normal-case shrink-0 font-normal uppercase">
          {tag}
        </span>
      {/if}
    </h2>
    {#if href && isUiV2()}
      <a
        {href}
        aria-label={linkLabel ?? m.common_see()}
        title={linkLabel ?? m.common_see()}
        class="text-dim hover:bg-surface-2 hover:text-fg relative -mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] transition-colors duration-150 after:absolute after:-inset-1.5">
        <Icon name="chevron-right" class="h-4.5 w-4.5" />
      </a>
    {:else if href}
      <a {href} class="btn-text group shrink-0">
        {linkLabel ?? m.common_see()}
        <Icon
          name="arrow-right"
          class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </a>
    {/if}
  </div>
  <div class="panel-body max-md:v2:bg-transparent max-md:v2:p-0 min-h-0 flex-1">
    {@render children()}
  </div>
</section>
