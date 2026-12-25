<script lang="ts">
  import {
    fetchAllPages,
    listPodcasts,
    searchPodcasts,
    upsertPodcastEntry,
  } from "#lib/api/client.js";
  import type { PodcastSummaryDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { workPath } from "@loomkeep/shared/rules";
  import {
    createSearchFilter,
    createTrackedStatuses,
    reportResults,
    type SearchPanelProps,
  } from "./panel-search.svelte.js";
  import type { ResultTile } from "./ResultTiles.svelte";
  import SearchResults from "./SearchResults.svelte";

  let props: SearchPanelProps = $props();

  const filter = createSearchFilter(() => props.query);
  const searchQuery = createApiQuery(() => ({
    key: keys.podcasts.search(filter.value),
    fetch: () => searchPodcasts(filter.value).then((r) => r.results),
    enabled: !!filter.value,
  }));
  const results = $derived(searchQuery.data ?? []);
  const shown = $derived(results.slice(0, props.limit));
  reportResults(() => ({
    ...props,
    count: results.length,
    filter: filter.value,
    loading: searchQuery.loading,
  }));

  const tracked = createTrackedStatuses(
    "podcasts",
    () => fetchAllPages((page) => listPodcasts({ page })),
    (entry) => entry.podcast.sourceId,
  );
  const addMut = createApiMutation(() => ({
    mutate: ({ source, sourceId }: PodcastSummaryDto) =>
      upsertPodcastEntry({ source, sourceId, status: "TO_LISTEN" }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  const works = $derived(
    shown.map((podcast): ResultTile => {
      const status = tracked.get(podcast.sourceId);
      return {
        href: workPath({ domain: "PODCASTS", sourceId: podcast.sourceId }),
        title: podcast.title,
        coverUrl: podcast.coverUrl,
        status: status ? { domain: "PODCASTS", status } : null,
        meta: "",
        note: podcast.author ?? undefined,
      };
    }),
  );
  const silent = $derived(!!props.limit || !!searchQuery.error);
</script>

<SearchResults
  filter={filter.value}
  query={searchQuery}
  found={results.length > 0}
  {works}
  square
  cardOf={(i) => ({ line: shown[i].author ?? m.podcast_kind() })}
  onadd={(i) => addMut.mutate(shown[i])}
  empty={silent ? undefined : m.search_podcast_empty()}
  hint={silent ? undefined : m.search_podcast_hint()} />
