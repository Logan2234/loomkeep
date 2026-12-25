<script lang="ts">
  import { searchCatalog, upsertLibraryEntry } from "#lib/api/client.js";
  import type { MediaSummaryDto } from "#lib/api/generated/contracts.js";
  import { createApiInfiniteQuery } from "#lib/api/infinite-query.svelte.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinMeta } from "#lib/ui/format.js";
  import LoadMoreSentinel from "#lib/ui/LoadMoreSentinel.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fetchTrackedMedia, trackKey } from "#lib/work/tracked-media.js";
  import type { PagedResult } from "@loomkeep/shared/contracts";
  import type { MediaType } from "@loomkeep/shared/enums";
  import { workPath } from "@loomkeep/shared/rules";
  import {
    createSearchFilter,
    reportResults,
    type SearchPanelProps,
  } from "./panel-search.svelte.js";
  import type { ResultTile } from "./ResultTiles.svelte";
  import { cardLine } from "./search-card-line.js";
  import SearchResults from "./SearchResults.svelte";

  // `type` is owned by the search page, as BookSearchPanel's `mode` is. A
  // `limit` also turns the infinite scroll off.
  let { type, ...props }: SearchPanelProps & { type?: MediaType } = $props();

  const filter = createSearchFilter(() => props.query);
  const searchQuery = createApiInfiniteQuery<
    PagedResult<MediaSummaryDto>,
    number,
    MediaSummaryDto
  >(() => ({
    key: keys.catalog.search({ query: filter.value, type }),
    fetch: (pageNum) => searchCatalog(filter.value, type, pageNum),
    getPageItems: (p) => p.items,
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.items.length > 0 ? allPages.length + 1 : undefined,
    enabled: !!filter.value,
    keepPreviousData: true,
  }));

  // The external catalog can return the same item across consecutive pages
  // if the underlying dataset shifts between requests — de-dupe locally,
  // keeping the first occurrence.
  const results = $derived.by(() => {
    const seen = new Set<string>();
    return searchQuery.data.filter((media) => {
      const key = `${media.source}:${media.sourceId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  const shown = $derived(results.slice(0, props.limit));
  reportResults(() => ({
    ...props,
    count: results.length,
    filter: filter.value,
    loading: searchQuery.loading,
  }));

  // Not `createTrackedStatuses`: a source id alone doesn't tell a film from a
  // series. A failed load only costs the "already added" flag.
  const trackedQuery = createApiQuery(() => ({
    key: keys.library.tracked(),
    fetch: fetchTrackedMedia,
  }));
  const addMut = createApiMutation(() => ({
    mutate: ({ source, sourceId, type }: MediaSummaryDto) =>
      upsertLibraryEntry({ source, sourceId, type, status: "PLANNED" }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  const works = $derived(
    shown.map((media): ResultTile => {
      const { type, sourceId } = media;
      const status = trackedQuery.data?.get(trackKey(type, sourceId));
      return {
        href: workPath({ domain: "MEDIA", type, sourceId }),
        title: media.title,
        coverUrl: media.coverUrl,
        adult: media.isAdult,
        status: status
          ? { domain: "MEDIA", status, movie: type === "MOVIE" }
          : null,
        meta: joinMeta(status ? null : MEDIA_TYPE_LABEL[type], media.year),
      };
    }),
  );
</script>

<SearchResults
  filter={filter.value}
  query={searchQuery}
  found={results.length > 0}
  {works}
  cardOf={(i) => ({
    line: cardLine(MEDIA_TYPE_LABEL[shown[i].type], shown[i].year),
  })}
  onadd={(i) => addMut.mutate(shown[i])}
  enterMs={prefersReducedMotion() ? 0 : 220}
  textGap="gap-1.5"
  loadingMore={searchQuery.isFetchingNextPage && !props.limit}
  empty={props.limit ? undefined : m.common_no_results()}
  hint={props.limit ? undefined : m.search_media_hint()}
  after={props.limit ? undefined : nextPage} />

{#snippet nextPage()}
  <LoadMoreSentinel query={searchQuery} />
{/snippet}
