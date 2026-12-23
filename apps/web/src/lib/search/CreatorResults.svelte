<script lang="ts">
  import type { CreatorSearchHitDto } from "#lib/api/generated/contracts.js";
  import { creatorPeek } from "#lib/creators/peek/peek.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import SideBlock from "#lib/work/stage/SideBlock.svelte";
  import { fade } from "svelte/transition";
  import CreatorAvatar from "./CreatorAvatar.svelte";
  import { creatorHitHref, creatorHitLine } from "./creator-search";

  // The V2 search's people, studios and franchises: beside the best match, or
  // on a row of their own that scrolls sideways on a phone.
  let {
    hits,
    title,
    column = false,
    onopen,
  }: {
    hits: CreatorSearchHitDto[];
    /** Left out for what continues a list above. */
    title?: string;
    column?: boolean;
    onopen?: (hit: CreatorSearchHitDto) => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const card =
    "creator-card hover:bg-surface-2 -mx-2 flex items-center gap-3 rounded-xl p-2 transition-colors duration-150";
</script>

{#snippet content(hit: CreatorSearchHitDto)}
  <CreatorAvatar {hit} />
  <span class="min-w-0">
    <span class="block truncate font-semibold">{hit.name}</span>
    <span class="text-dim block truncate text-sm">{creatorHitLine(hit)}</span>
  </span>
{/snippet}

{#snippet list()}
  <ul
    class={column
      ? "flex flex-col gap-1"
      : title === undefined
        ? "flex flex-col gap-1 md:grid md:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] md:gap-x-6"
        : "no-scrollbar -mx-5 flex gap-6 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] md:gap-x-6 md:overflow-visible md:px-0"}>
    {#each hits as hit (`${hit.source}:${hit.kind}:${hit.id}`)}
      <li
        class={column || title === undefined ? "" : "w-64 shrink-0 md:w-auto"}
        in:fade={{ duration: reduced ? 0 : 180 }}>
        {#if hit.kind === "FRANCHISE"}
          <a
            href={creatorHitHref(hit)}
            class={card}
            onclick={() => onopen?.(hit)}>
            {@render content(hit)}
          </a>
        {:else}
          <a
            href={creatorHitHref(hit)}
            class={card}
            use:creatorPeek={{
              ref: hit,
              studio: hit.kind === "STUDIO" ? "COMPANY" : undefined,
              photoUrl: hit.kind === "PERSON" ? hit.imageUrl : null,
            }}
            onclick={() => onopen?.(hit)}>
            {@render content(hit)}
          </a>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#if title}
  <SideBlock {title}>{@render list()}</SideBlock>
{:else}
  {@render list()}
{/if}
