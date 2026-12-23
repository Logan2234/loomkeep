<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { currentHomeGate } from "#lib/home/gate.js";
  import {
    DEFAULT_QUICK_LINKS,
    resolveQuickLinks,
  } from "#lib/home/quick-links.js";
  import { bodyOf, type BoxSize } from "#lib/home/sizing.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import LinkIcon from "../LinkIcon.svelte";
  import WidgetShell from "../WidgetShell.svelte";
  import { m } from "#lib/paraglide/messages.js";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const links = $derived(
    resolveQuickLinks(
      widget.config?.links ?? DEFAULT_QUICK_LINKS,
      currentHomeGate(),
    ),
  );
  // Headerless, like the old home's sidebar block: the links are their own
  // label. A wide widget lays them out in columns.
  const columns = $derived(
    Math.max(1, Math.min(4, Math.floor((size.width - 16) / 220))),
  );

  const def = HOME_WIDGETS.quickLinks;
  // The V2 titles the block like the others, unless it is too short for both.
  const MIN_TITLED_HEIGHT = 150;
  const titled = $derived(size.height >= MIN_TITLED_HEIGHT);
  // One column shares the height between its rows: a block sized before the
  // title still shows every link. A phone's block grows with them instead.
  const rowHeight = $derived(
    layout.compact
      ? 44
      : Math.min(
          44,
          Math.max(32, Math.floor(bodyOf(size).height / links.length)),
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
      class="no-scrollbar max-h-full {columns > 1
        ? 'flex flex-wrap gap-1.5'
        : '-mx-2'} overflow-y-auto">
      {#each links as link (link.key)}
        <li>
          <a
            href={link.href}
            target={link.external ? "_blank" : undefined}
            rel={link.external ? "noopener noreferrer" : undefined}
            style:height={columns > 1 ? undefined : `${rowHeight}px`}
            class="flex items-center gap-2.5 rounded-[10px] px-2 font-medium transition-[background-color,transform] active:scale-[0.98] {columns >
            1
              ? 'bg-hover hover:bg-surface-2 h-9 px-3 text-sm'
              : 'hover:bg-hover'}">
            <LinkIcon icon={link.icon} emoji={link.emoji} />
            <span class="min-w-0 truncate">{link.label}</span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#if isUiV2()}
  {#if titled}
    <WidgetShell icon={def.icon} title={def.title()}>
      {@render v2Links()}
    </WidgetShell>
  {:else}
    <div class="h-full px-4.25 py-2">{@render v2Links()}</div>
  {/if}
{:else}
  <section class="card flex h-full min-h-full flex-col overflow-hidden p-2">
    {#if links.length > 0}
      <ul
        class="no-scrollbar grid min-h-0 flex-1 content-start gap-x-2 overflow-y-auto"
        style:grid-template-columns={`repeat(${columns}, minmax(0, 1fr))`}>
        {#each links as link (link.key)}
          <li>
            <a
              href={link.href}
              target={link.external ? "_blank" : undefined}
              rel={link.external ? "noopener noreferrer" : undefined}
              class="hover:bg-surface-2 group flex h-10 items-center gap-3 rounded-lg px-2.5 transition-colors">
              <LinkIcon icon={link.icon} emoji={link.emoji} />
              <span class="min-w-0 flex-1 truncate text-sm font-semibold">
                {link.label}
              </span>
              <Icon
                name={link.external ? "external" : "chevron-right"}
                class="text-dim h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      {@render empty()}
    {/if}
  </section>
{/if}
