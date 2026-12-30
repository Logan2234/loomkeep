<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { currentHomeGate } from "#lib/home/gate.js";
  import {
    DEFAULT_QUICK_LINKS,
    resolveQuickLinks,
  } from "#lib/home/quick-links.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import LinkIcon from "../LinkIcon.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let {
    widget,
    size,
    stacked = false,
  }: { widget: HomeWidgetBody; size: BoxSize; stacked?: boolean } = $props();

  const links = $derived(
    resolveQuickLinks(
      widget.config?.links ?? DEFAULT_QUICK_LINKS,
      currentHomeGate(),
    ),
  );

  const def = HOME_WIDGETS.quickLinks;
  // Titled like the others, unless it is too short for both.
  const MIN_TITLED_HEIGHT = 150;
  const titled = $derived(size.height >= MIN_TITLED_HEIGHT);
  // The tiles fill the width: all on one line when they fit, two by two in a
  // narrow block. The icon goes beside the label once they are too low.
  const STACKED = 58;
  const body = $derived(
    titled
      ? bodyOf(size)
      : { width: size.width - 34, height: size.height - 16 },
  );
  const tileColumns = $derived(
    Math.max(
      1,
      Math.min(
        links.length,
        Math.max(2, Math.floor(body.width / (stacked ? 145 : 125))),
      ),
    ),
  );
  const tileRows = $derived(Math.ceil(links.length / tileColumns));
  const tileHeight = $derived(
    layout.compact || stacked
      ? 68
      : Math.min(
          84,
          Math.max(38, Math.floor((body.height + 10) / tileRows) - 10),
        ),
  );
</script>

{#snippet empty()}
  <p
    class="text-dim flex h-full items-center justify-center text-center text-sm">
    {m.home_quick_links_empty()}
  </p>
{/snippet}

{#snippet v2Links()}
  {#if links.length === 0}
    {@render empty()}
  {:else}
    <ul
      class="no-scrollbar grid gap-2.5 {layout.compact
        ? ''
        : 'h-full'} overflow-y-auto"
      style:grid-template-columns={`repeat(${tileColumns}, minmax(0, 1fr))`}
      style:grid-auto-rows={`${tileHeight}px`}>
      {#each links as link (link.key)}
        <li>
          <a
            href={link.href}
            target={link.external ? "_blank" : undefined}
            rel={link.external ? "noopener noreferrer" : undefined}
            class="group bg-surface hover:bg-surface-2 flex h-full rounded-[13px] px-3 transition-[background-color,transform] duration-150 active:scale-[0.97] motion-reduce:transition-none {tileHeight >=
            STACKED
              ? 'flex-col justify-between py-2.5'
              : 'items-center gap-2.5'}">
            <span
              class="transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none">
              <LinkIcon icon={link.icon} emoji={link.emoji} />
            </span>
            <span class="min-w-0 truncate text-[0.90625rem] font-semibold">
              {link.label}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#if titled}
  <WidgetShell icon={def.icon} title={def.title()}>
    {@render v2Links()}
  </WidgetShell>
{:else}
  <div class="h-full px-4.25 py-2">{@render v2Links()}</div>
{/if}
