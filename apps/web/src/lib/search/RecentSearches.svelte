<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { flip } from "svelte/animate";
  import { scale } from "svelte/transition";
  import CreatorAvatar from "./CreatorAvatar.svelte";
  import {
    forgetSearch,
    recentKey,
    rememberCreator,
    type RecentSearch,
  } from "./recent-searches.js";

  // The last searches acted on, under the empty field.
  let {
    recent = $bindable(),
    onpick,
    class: cls = "",
  }: {
    recent: RecentSearch[];
    onpick: (term: string) => void;
    class?: string;
  } = $props();

  const reducedMotion = prefersReducedMotion();
</script>

<section class={cls}>
  <h2
    class="text-dim v2:text-fg v2:font-display v2:text-xl v2:font-bold mb-2.5 text-sm font-semibold">
    {m.search_recent_title()}
  </h2>
  <ul class="flex flex-wrap gap-2">
    {#each recent as item (recentKey(item))}
      {@const label = typeof item === "string" ? item : item.name}
      <li
        class="recent-term"
        animate:flip={{ duration: reducedMotion ? 0 : 180 }}
        out:scale={{ duration: reducedMotion ? 0 : 120, start: 0.9 }}>
        {#if typeof item === "string"}
          <button
            type="button"
            class="recent-term-pick"
            onclick={() => onpick(item)}>
            <Icon name="search" class="text-dim h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{item}</span>
          </button>
        {:else}
          <a
            href={item.href}
            class="recent-term-pick"
            onclick={() => (recent = rememberCreator(item))}>
            <CreatorAvatar hit={item} size="sm" />
            <span class="truncate">{item.name}</span>
          </a>
        {/if}
        <button
          type="button"
          class="recent-term-forget"
          aria-label={m.search_recent_remove({ term: label })}
          title={m.search_recent_remove({ term: label })}
          onclick={() => (recent = forgetSearch(item))}>
          <Icon name="x" class="h-3.5 w-3.5" />
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .recent-term {
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    transition:
      border-color 0.2s ease,
      background-color 0.2s ease;
  }

  :global(html[data-ui="v2"]) .recent-term {
    border-color: transparent;
    border-radius: 10px;
  }

  :global(html[data-ui="v2"]) .recent-term:hover {
    background: var(--surface-2);
  }

  .recent-term:hover,
  .recent-term:focus-within {
    border-color: var(--accent);
  }

  .recent-term-pick {
    display: flex;
    min-width: 0;
    min-height: 2.5rem;
    align-items: center;
    gap: 0.45rem;
    padding-left: 0.85rem;
    font-size: 0.875rem;
    font-weight: 600;
  }

  .recent-term-forget {
    display: grid;
    width: 2.25rem;
    height: 2.5rem;
    flex-shrink: 0;
    place-items: center;
    color: var(--dim);
    transition: color 0.2s ease;
  }

  .recent-term-forget:hover {
    color: var(--fg);
  }
</style>
