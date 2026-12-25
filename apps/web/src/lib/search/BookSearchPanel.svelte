<script lang="ts">
  import {
    fetchAllPages,
    listBooks,
    searchBooks,
    upsertBookEntry,
  } from "#lib/api/client.js";
  import type { BookSummaryDto } from "#lib/api/generated/contracts.js";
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
  import { cardLine } from "./search-card-line.js";
  import SearchResults from "./SearchResults.svelte";

  // `mode` is owned by the search page, as MediaSearchPanel's `type` is.
  let {
    mode = "title",
    ...props
  }: SearchPanelProps & { mode?: "title" | "isbn" } = $props();

  // ISBNs are typed or scanned with dashes or spaces ("978-2-07-036822-8");
  // Solr's isbn field is indexed as the bare digit string. Open Library's Solr
  // parses `isbn:…` as a field-scoped query: real upstream syntax, not
  // something this app invents.
  function isbnFilter(text: string) {
    const digits = text.replace(/[^0-9Xx]/g, "");
    return digits && `isbn:${digits}`;
  }
  const filter = createSearchFilter(() =>
    mode === "isbn" ? isbnFilter(props.query) : props.query,
  );

  const searchQuery = createApiQuery(() => ({
    key: keys.books.search(filter.value),
    fetch: () => searchBooks(filter.value).then((r) => r.results),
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
    "books",
    () => fetchAllPages((page) => listBooks({ page })),
    (entry) => entry.book.sourceId,
  );
  const addMut = createApiMutation(() => ({
    mutate: ({ source, sourceId }: BookSummaryDto) =>
      upsertBookEntry({ source, sourceId, status: "TO_READ" }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  const works = $derived(
    shown.map((book): ResultTile => {
      const status = tracked.get(book.sourceId);
      return {
        href: workPath({ domain: "BOOKS", sourceId: book.sourceId }),
        title: book.title,
        coverUrl: book.coverUrl,
        adult: book.isAdult,
        status: status ? { domain: "BOOKS", status } : null,
        meta: String(book.year ?? ""),
        note: book.authors[0],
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
    line: cardLine(shown[i].authors[0], shown[i].year) || m.common_Book(),
  })}
  onadd={(i) => addMut.mutate(shown[i])}
  empty={props.limit ? undefined : m.search_books_empty()}
  hint={props.limit ? undefined : m.search_books_hint()} />
