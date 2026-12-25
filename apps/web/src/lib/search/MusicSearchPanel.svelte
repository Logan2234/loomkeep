<script lang="ts">
  import {
    fetchAllPages,
    listMusic,
    searchMusic,
    upsertMusicEntry,
  } from "#lib/api/client.js";
  import type { MusicSummaryDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { albumTypeLabel } from "#lib/constants/album-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinMeta } from "#lib/ui/format.js";
  import { workPath } from "@loomkeep/shared/rules";
  import {
    createSearchFilter,
    createTrackedStatuses,
    reportResults,
    type SearchPanelProps,
  } from "./panel-search.svelte.js";
  import type { ResultTile } from "./ResultTiles.svelte";
  import { cardLine } from "./search-card-line.js";
  import SearchResults from "./SearchResults.svelte";

  let props: SearchPanelProps = $props();

  const filter = createSearchFilter(() => props.query);
  const searchQuery = createApiQuery(() => ({
    key: keys.music.search(filter.value),
    fetch: () => searchMusic(filter.value).then((r) => r.results),
    enabled: !!filter.value,
  }));
  const results = $derived(searchQuery.data ?? []);
  // A listening journal logs records: singles only on request.
  let showSingles = $state(false);
  const singleCount = $derived(
    results.filter((album) => album.albumType === "Single").length,
  );
  const listed = $derived(
    showSingles
      ? results
      : results.filter((album) => album.albumType !== "Single"),
  );
  const shown = $derived(listed.slice(0, props.limit));
  reportResults(() => ({
    ...props,
    count: listed.length,
    filter: filter.value,
    loading: searchQuery.loading,
  }));

  const tracked = createTrackedStatuses(
    "music",
    () => fetchAllPages((page) => listMusic({ page })),
    (entry) => entry.album.sourceId,
  );
  const addMut = createApiMutation(() => ({
    mutate: ({ source, sourceId }: MusicSummaryDto) =>
      upsertMusicEntry({ source, sourceId, status: "TO_LISTEN" }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  /** What a release is, when it isn't an album. */
  const kindOf = ({ albumType }: MusicSummaryDto) =>
    albumType && albumType !== "Album" ? albumTypeLabel(albumType) : null;
  const works = $derived(
    shown.map((album): ResultTile => {
      const status = tracked.get(album.sourceId);
      return {
        href: workPath({ domain: "MUSIC", sourceId: album.sourceId }),
        title: album.title,
        coverUrl: album.coverUrl,
        status: status ? { domain: "MUSIC", status } : null,
        meta: joinMeta(kindOf(album), album.year),
        note: album.artists.join(", "),
      };
    }),
  );
</script>

<SearchResults
  filter={filter.value}
  query={searchQuery}
  found={results.length > 0}
  {works}
  square
  cardOf={(i) => ({
    line: cardLine(shown[i].artists[0], shown[i].year) || m.music_album(),
    badge: kindOf(shown[i]),
  })}
  onadd={(i) => addMut.mutate(shown[i])}
  empty={props.limit ? undefined : m.search_music_empty()}
  hint={props.limit ? undefined : m.search_music_hint()}
  after={singles} />

{#snippet singles()}
  {#if !props.limit && !showSingles && singleCount > 0}
    <button
      type="button"
      class="btn btn-ghost border-border mt-4 border"
      onclick={() => (showSingles = true)}>
      {m.search_music_show_singles({ count: singleCount })}
    </button>
  {/if}
{/snippet}
