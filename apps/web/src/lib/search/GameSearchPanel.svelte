<script lang="ts">
  import {
    fetchAllPages,
    listGames,
    searchGames,
    upsertGameEntry,
  } from "#lib/api/client.js";
  import type { GameSummaryDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { IGDB_API } from "#lib/constants/external-links.js";
  import { searchViaLabel, versionKindLabel } from "#lib/games/game-kinds.js";
  import { m } from "#lib/paraglide/messages.js";
  import { joinMeta } from "#lib/ui/format.js";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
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
    key: keys.games.search(filter.value),
    fetch: () => searchGames(filter.value).then((r) => r.results),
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
    "games",
    () => fetchAllPages((page) => listGames({ page })),
    (entry) => entry.game.sourceId,
  );
  const addMut = createApiMutation(() => ({
    mutate: ({ source, sourceId }: GameSummaryDto) =>
      upsertGameEntry({ source, sourceId, status: "BACKLOG" }),
    invalidates: invalidate.library(),
    errorToast: true,
  }));

  const kindOf = (game: (typeof results)[number]) =>
    game.kind ? versionKindLabel(game.kind) : null;
  const works = $derived(
    shown.map((game): ResultTile => {
      const status = tracked.get(game.sourceId);
      return {
        href: workPath({ domain: "GAMES", sourceId: game.sourceId }),
        title: game.title,
        coverUrl: game.coverUrl,
        adult: game.isAdult,
        status: status ? { domain: "GAMES", status } : null,
        meta: joinMeta(game.year, kindOf(game)),
        note: game.via.map(searchViaLabel).join(", "),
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
    line: cardLine(m.game_type(), shown[i].year, kindOf(shown[i])),
    notes: shown[i].via.map(searchViaLabel),
  })}
  onadd={(i) => addMut.mutate(shown[i])}
  empty={props.limit ? undefined : m.search_games_empty()}
  hint={props.limit ? undefined : m.search_games_hint()}
  after={props.limit ? undefined : igdbNotice} />

{#snippet igdbNotice()}
  <!-- Attribution required by the IGDB API/Data Commercial Usage
         Addendum: linked mention after IGDB results on the search page. -->
  <a
    href={IGDB_API}
    target="_blank"
    rel="noopener noreferrer"
    class="text-dim hover:text-accent text-micro mt-4 flex w-fit items-center gap-1.5 transition-colors">
    <ProviderMark brand="igdb" decorative class="h-3 w-3 shrink-0 opacity-70" />
    {m.datasource_igdb_notice()}
  </a>
{/snippet}
