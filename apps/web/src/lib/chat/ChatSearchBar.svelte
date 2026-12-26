<script lang="ts">
  // Search in one conversation or one work's discussion: it takes the place of
  // the header, the results that of the messages. Picking one brings it into
  // view. In the V1, a bar under the header.
  import { debouncedValue } from "#lib/ui/debounced-value.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    CHAT_SEARCH_LIMIT,
    CHAT_SEARCH_MIN_LENGTH,
  } from "@loomkeep/shared/contracts";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { fade, slide } from "svelte/transition";
  import { aroundMatch, type SearchHit } from "./conversation-presentation";

  let {
    key,
    search,
    label = m.chat_search_messages(),
    mode = "panel",
    onpick,
    onclose,
  }: {
    key: (query: string) => readonly unknown[];
    label?: string;
    mode?: "panel" | "full" | "sheet";
    search: (query: string) => Promise<SearchHit[]>;
    onpick: (id: string) => void;
    onclose: () => void;
  } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();
  let barHeight = $state(0);
  let input = $state<HTMLInputElement | null>(null);
  let typed = $state("");
  const searched = debouncedValue(() => typed.trim(), 250, "");
  const query = $derived(searched.current);

  $effect(() => {
    input?.focus();
  });

  const resultsQuery = createApiQuery(() => ({
    key: key(query),
    fetch: () => search(query),
    enabled: query.length >= CHAT_SEARCH_MIN_LENGTH,
    keepPreviousData: true,
  }));
  const results = $derived(
    query.length >= CHAT_SEARCH_MIN_LENGTH ? (resultsQuery.data ?? []) : [],
  );

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onclose();
  }

  const found = $derived(
    results.length >= CHAT_SEARCH_LIMIT
      ? m.chat_search_found_first({ count: results.length })
      : results.length > 1
        ? m.chat_search_found_many({ count: results.length })
        : m.chat_search_found_one({ count: results.length }),
  );
</script>

{#if v2}
  <!-- Its frame is the conversation's, which is positioned. -->
  <div
    bind:clientHeight={barHeight}
    in:fade={{ duration: reduced ? 0 : 150 }}
    class="flex shrink-0 items-center gap-1 py-3 pr-4 pl-1.5">
    <button
      type="button"
      class="btn-icon h-10 w-10"
      aria-label={m.chat_search_close()}
      onclick={onclose}>
      <Icon name="chevron-left" class="h-5 w-5" />
    </button>
    <div class="relative min-w-0 flex-1">
      <Icon
        name="search"
        class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
      <input
        bind:this={input}
        bind:value={typed}
        data-chat-search
        enterkeyhint="search"
        aria-label={label}
        placeholder={label}
        class="input bg-hover focus:border-accent h-11 rounded-xl border-transparent py-0 pl-9 text-base transition-colors duration-150"
        {onkeydown} />
    </div>
  </div>

  {#if query.length >= CHAT_SEARCH_MIN_LENGTH}
    <div
      transition:fade={{ duration: reduced ? 0 : 150 }}
      class="absolute inset-x-0 bottom-0 z-20 overflow-y-auto px-3 pb-3 {mode ===
      'panel'
        ? 'bg-surface'
        : 'bg-bg'}"
      style:top={`${barHeight}px`}>
      <p class="text-dim px-2.5 pb-1.5 text-sm" aria-live="polite">
        {#if results.length > 0}
          {found}
        {:else}
          {resultsQuery.loading ? m.common_loading() : m.common_no_results()}
        {/if}
      </p>
      {#each results as result (result.id)}
        {@const part = aroundMatch(result.text, query)}
        <button
          type="button"
          class="hover:bg-surface-2 flex w-full items-center gap-3 rounded-[14px] p-2.5 text-left transition-colors duration-150"
          onclick={() => onpick(result.id)}>
          <Avatar
            seed={result.author?.username ?? "?"}
            url={result.author?.avatarUrl}
            size={40} />
          <span class="min-w-0 flex-1">
            <span class="flex items-baseline justify-between gap-2">
              <span class="truncate font-semibold">{result.who}</span>
              <span class="text-dim shrink-0 text-sm">
                {formatDate(result.createdAt, {
                  day: "numeric",
                  month: "short",
                })}
              </span>
            </span>
            <span class="text-soft line-clamp-2 text-[0.95rem]">
              {part.before}{#if part.match}<mark
                  class="bg-accent/20 text-accent rounded-sm">
                  {part.match}
                </mark>{/if}{part.after}
            </span>
          </span>
        </button>
      {/each}
    </div>
  {/if}
{:else}
  <div
    transition:slide={{ duration: reduced ? 0 : 200 }}
    class="border-border bg-surface relative z-20 shrink-0 border-b px-3 py-2">
    <div class="flex items-center gap-2">
      <div class="relative min-w-0 flex-1">
        <Icon
          name="search"
          class="text-dim pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
        <input
          bind:this={input}
          bind:value={typed}
          data-chat-search
          enterkeyhint="search"
          aria-label={label}
          placeholder={label}
          class="input focus:border-accent h-9 py-0 pl-9 text-sm transition-colors duration-150"
          {onkeydown} />
      </div>
      <button
        type="button"
        class="btn-icon"
        aria-label={m.common_close()}
        onclick={onclose}>
        <Icon name="x" class="h-4 w-4" />
      </button>
    </div>

    {#if query.length >= CHAT_SEARCH_MIN_LENGTH}
      <div
        transition:slide={{ duration: reduced ? 0 : 150 }}
        class="border-border bg-surface absolute inset-x-0 top-full z-30 max-h-72 overflow-y-auto border-b shadow-lg">
        {#each results as result (result.id)}
          <button
            type="button"
            class="hover:bg-surface-2 flex w-full flex-col gap-0.5 px-4 py-2 text-left transition-colors duration-150"
            onclick={() => onpick(result.id)}>
            <span class="text-dim text-micro font-mono">
              {result.who} · {formatDate(result.createdAt, {
                day: "2-digit",
                month: "2-digit",
                year: "2-digit",
              })}
            </span>
            <span class="line-clamp-2 text-sm">{result.text}</span>
          </button>
        {:else}
          <p class="text-dim px-4 py-3 text-sm" aria-live="polite">
            {resultsQuery.loading ? m.common_loading() : m.common_no_results()}
          </p>
        {/each}
      </div>
    {/if}
  </div>
{/if}
