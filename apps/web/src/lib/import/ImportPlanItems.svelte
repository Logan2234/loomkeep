<script lang="ts">
  import type {
    ImportMatchDto,
    ImportPlanItemDto,
  } from "#lib/api/generated/contracts.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";

  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { formatRating } from "#lib/ui/format.js";
  import {
    importItemMarks,
    importItemSubtitle,
    importItemTitle,
  } from "./import-presentation";
  import type { SelectOption } from "#lib/types/select-option.js";
  import type { useMatchSearch } from "./match-search.svelte";

  // One group of an import's review: each item ticked or not, its match, and
  // the search that replaces it.
  let {
    items,
    included,
    statuses,
    statusOptions,
    matchOf,
    search,
    ontoggle,
    onchoose,
  }: {
    items: ImportPlanItemDto[];
    included: ReadonlySet<string>;
    /** The status chosen for each item, set from here. */
    statuses: Map<string, string>;
    /** Per-item statuses (books, games, podcasts); none for media, which derives its own. */
    statusOptions: SelectOption[];
    matchOf: (item: ImportPlanItemDto) => ImportMatchDto | null;
    search: ReturnType<typeof useMatchSearch>;
    ontoggle: (key: string) => void;
    onchoose: (key: string, match: ImportMatchDto) => void;
  } = $props();
</script>

{#snippet matching(item: ImportPlanItemDto)}
  {#if search.key === item.key}
    <div class="bg-surface rounded-xl border border-transparent p-3">
      <form
        onsubmit={(e) => {
          e.preventDefault();
          search.run();
        }}
        class="mb-2 flex gap-2">
        <input
          type="text"
          name="matchQuery"
          aria-label={m.import_match_search()}
          enterkeyhint="search"
          class="input flex-1"
          placeholder={m.import_match_search()}
          bind:value={search.query} />
        <button class="btn btn-primary" disabled={search.searching}>
          {search.searching ? "…" : m.common_search_action()}
        </button>
      </form>
      {#if search.error}
        <p role="alert" class="text-danger text-xs">
          {search.error}
        </p>
      {:else if search.results.length > 0}
        <ul class="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {#each search.results as r (`${r.source}:${r.sourceId}`)}
            <li>
              <button
                class="hover:bg-surface-2 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
                onclick={() => onchoose(item.key, r)}>
                <div class="h-10 w-7 shrink-0 overflow-hidden rounded">
                  <Poster src={r.coverUrl} title={r.title} alt="" />
                </div>
                <span class="min-w-0 flex-1 truncate">
                  {r.title}
                  {#if r.year}<span class="text-dim">
                      · {r.year}
                    </span>{/if}
                </span>
                {#if r.type}<span class="timecode text-xs">
                    {r.type === "MOVIE"
                      ? m.media_movie()
                      : r.type === "SERIES"
                        ? m.media_series()
                        : m.media_anime_label()}
                  </span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {:else if !search.searching}
        <p class="timecode text-xs">
          {m.import_match_search_hint()}
        </p>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet status(item: ImportPlanItemDto)}
  <Combobox
    label={m.common_status()}
    name="status"
    options={statusOptions}
    values={[statuses.get(item.key) ?? statusOptions[0].value]}
    disabled={!included.has(item.key)}
    onChange={(v) => statuses.set(item.key, v[0] ?? statusOptions[0].value)} />
{/snippet}

{#snippet matchButton(item: ImportPlanItemDto)}
  <button
    type="button"
    class="btn btn-ghost btn-sm shrink-0"
    onclick={() => search.toggle(item, matchOf(item))}>
    {m.import_match()}
  </button>
{/snippet}

<ul class="mt-1">
  {#each items as item (item.key)}
    {@const match = matchOf(item)}
    {@const sourceTitle = importItemTitle(item)}
    {@const marks = importItemMarks(item)}
    {@const square =
      item.context?.kind === "album" || item.context?.kind === "podcast"}
    {@const facts = [
      match && match.title !== sourceTitle ? sourceTitle : null,
      importItemSubtitle(item, { marks: false }),
      item.alreadyInLibrary ? m.import_already_tracked() : null,
      !match && item.apiError ? m.import_item_unanswered() : null,
    ].filter((fact) => fact !== null)}
    <li class="flex flex-col gap-2 py-2.5">
      <div class="flex items-center gap-3 md:gap-4">
        <input
          type="checkbox"
          name="itemKeys"
          value={item.key}
          aria-label={match?.title ?? sourceTitle}
          class="size-5.5 shrink-0"
          checked={included.has(item.key)}
          disabled={!match}
          onchange={() => ontoggle(item.key)} />
        <span
          class="bg-surface-2 text-dim grid w-12 shrink-0 place-items-center overflow-hidden rounded-lg md:w-13 {square
            ? 'aspect-square'
            : 'aspect-2/3'}">
          {#if match?.coverUrl}
            <img
              src={match.coverUrl}
              alt=""
              loading="lazy"
              class="h-full w-full object-cover"
              decoding="async" />
          {:else if !match}
            <Icon name="search" class="h-4.5 w-4.5" />
          {/if}
        </span>
        <div class="min-w-0 flex-1">
          <p class="leading-snug font-semibold wrap-anywhere">
            {match?.title ?? sourceTitle}
            {#if marks.favorite}
              <span class="text-accent text-sm" aria-hidden="true">♥</span>
              <span class="sr-only">{m.common_favorite()}</span>
            {/if}
          </p>
          {#if facts.length > 0}
            <p class="text-soft text-[0.9375rem] leading-snug wrap-anywhere">
              {facts.join(" · ")}
            </p>
          {/if}
          {#if layout.compact && (statusOptions.length > 0 || !match)}
            <div class="mt-2 flex flex-wrap items-center gap-2">
              {#if statusOptions.length > 0}{@render status(item)}{/if}
              {#if !match}{@render matchButton(item)}{/if}
            </div>
          {/if}
        </div>
        {#if marks.rating !== null}
          <span
            class="font-display text-accent shrink-0 text-2xl leading-none font-extrabold">
            {formatRating(marks.rating)}
            <span class="sr-only">/10</span>
          </span>
        {/if}
        {#if !match}
          {#if !layout.compact}{@render matchButton(item)}{/if}
        {:else if layout.compact}
          <button
            type="button"
            class="btn-icon -mr-2 shrink-0"
            aria-label={m.common_change()}
            onclick={() => search.toggle(item, match)}>
            <Icon name="edit" class="h-4.5 w-4.5" />
          </button>
        {:else}
          <button
            type="button"
            class="text-dim hover:text-fg shrink-0 text-[0.9375rem] transition-colors"
            onclick={() => search.toggle(item, match)}>
            {m.common_change()}
          </button>
        {/if}
        {#if statusOptions.length > 0 && !layout.compact}
          {@render status(item)}
        {/if}
      </div>
      {@render matching(item)}
    </li>
  {/each}
</ul>
