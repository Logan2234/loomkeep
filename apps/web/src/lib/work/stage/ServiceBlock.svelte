<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { SERVICE_BRANDS } from "#lib/work/service-brands.js";
  import ServiceMark from "#lib/work/ServiceMark.svelte";
  import type { GameStore, ListenService } from "@loomkeep/shared/contracts";
  import type { Snippet } from "svelte";
  import { slide } from "svelte/transition";
  import SideBlock from "./SideBlock.svelte";

  // Where to play or to listen, beside a V2 work: the viewer's own service
  // first, the rest once asked for.
  interface ServiceLink {
    service: GameStore | ListenService;
    url: string;
    /** Why this one matters: "Bought here". */
    note?: string | null;
  }

  let {
    title,
    links,
    shown = 3,
    children,
  }: {
    title: string;
    links: ServiceLink[];
    shown?: number;
    /** Under the services. */
    children?: Snippet;
  } = $props();

  const reduced = prefersReducedMotion();
  let unfolded = $state(false);

  const ordered = $derived([
    ...links.filter((link) => link.note),
    ...links.filter((link) => !link.note),
  ]);
  // Folding a single line would take as much room as the line.
  const cut = $derived(ordered.length <= shown + 1 ? ordered.length : shown);
</script>

{#snippet row(link: ServiceLink)}
  <li>
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      class="group flex items-center gap-3">
      <span
        class="bg-surface-2 group-hover:bg-border grid h-11 w-11 shrink-0 place-items-center rounded-[10px] transition-colors duration-150">
        <ServiceMark service={link.service} class="h-5.5 w-5.5" />
      </span>
      <span class="min-w-0">
        <span
          class="group-hover:text-accent block truncate font-semibold transition-colors">
          {SERVICE_BRANDS[link.service].name}
        </span>
        {#if link.note}
          <span class="text-dim block text-sm">{link.note}</span>
        {/if}
      </span>
    </a>
  </li>
{/snippet}

<SideBlock {title}>
  {#if ordered.length > 0}
    <ul class="flex flex-col gap-3">
      {#each ordered.slice(0, cut) as link (link.service)}
        {@render row(link)}
      {/each}
    </ul>
  {/if}
  {#if unfolded}
    <ul
      class="flex flex-col gap-3 pt-3"
      transition:slide={{ duration: reduced ? 0 : 220 }}>
      {#each ordered.slice(cut) as link (link.service)}
        {@render row(link)}
      {/each}
    </ul>
  {/if}
  {#if cut < ordered.length}
    <button
      type="button"
      class="link-accent mt-3 block"
      aria-expanded={unfolded}
      onclick={() => (unfolded = !unfolded)}>
      {unfolded
        ? m.common_see_less()
        : m.work_see_more_count({ count: ordered.length - cut })}
    </button>
  {/if}
  {@render children?.()}
</SideBlock>
