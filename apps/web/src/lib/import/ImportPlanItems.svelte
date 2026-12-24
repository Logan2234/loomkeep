<script lang="ts">
  import type {
    ImportMatchDto,
    ImportPlanItemDto,
  } from "#lib/api/generated/contracts.js";
  import Combobox from "#lib/ui/Combobox.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import { m } from "#lib/paraglide/messages.js";

  import { importItemSubtitle, importItemTitle } from "./import-presentation";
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

<ul class="divide-border mt-3 flex flex-col divide-y">
  {#each items as item, i (i)}
    {@const match = matchOf(item)}
    {@const sourceTitle = importItemTitle(item)}
    {@const subtitle = importItemSubtitle(item)}
    {@const on = included.has(item.key)}
    <li class="flex flex-col gap-2 py-2.5">
      <div class="flex items-center gap-3">
        <input
          type="checkbox"
          name="itemKeys"
          value={item.key}
          aria-label={match?.title ?? sourceTitle}
          class="accent-accent h-4 w-4 shrink-0"
          checked={on}
          disabled={!match}
          onchange={() => ontoggle(item.key)} />
        <div class="bg-surface-2 h-12 w-9 shrink-0 overflow-hidden rounded">
          {#if match?.coverUrl}
            <img
              src={match.coverUrl}
              alt=""
              loading="lazy"
              class="h-full w-full object-cover"
              decoding="async" />
          {/if}
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold">
            {match?.title ?? sourceTitle}
          </p>
          <p class="timecode truncate text-xs">
            {#if match && match.title !== sourceTitle}
              {sourceTitle} ·
            {/if}
            {#if subtitle}{subtitle}{/if}
            {#if item.alreadyInLibrary}
              · <span class="text-dim">{m.import_already_tracked()}</span>
            {/if}
          </p>
        </div>
        {#if match}
          <button
            class="chip text-xs"
            onclick={() => search.toggle(item, match)}>
            {m.common_change()}
          </button>
        {:else}
          <button
            class="chip text-danger text-xs"
            onclick={() => search.toggle(item, match)}>
            {m.import_match()}
          </button>
        {/if}
        {#if statusOptions.length > 0}
          <Combobox
            label={m.common_status()}
            name="status"
            options={statusOptions}
            values={[statuses.get(item.key) ?? statusOptions[0].value]}
            disabled={!on}
            onChange={(v) =>
              statuses.set(item.key, v[0] ?? statusOptions[0].value)} />
        {/if}
      </div>

      {#if search.key === item.key}
        <div class="border-border bg-bg rounded-lg border p-3">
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
    </li>
  {/each}
</ul>
