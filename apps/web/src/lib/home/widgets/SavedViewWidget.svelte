<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type {
    HomeWidgetBody,
    SavedViewDto,
  } from "#lib/api/generated/contracts.js";
  import {
    getSavedViews,
    listBooks,
    listGames,
    listLibrary,
    listMusic,
    listPodcasts,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { savedViewHref } from "#lib/library/saved-views.js";
  import type { MusicStatus, PodcastStatus } from "@loomkeep/shared/enums";
  import {
    type MediaSortKey,
    type BookSortKey,
    type GameSortKey,
    type MusicSortKey,
    type PodcastSortKey,
    type MediaFilterStatus,
    type GameFilterStatus,
    type BookFilterStatus,
  } from "@loomkeep/shared/contracts";
  import PosterRail from "../PosterRail.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const def = HOME_WIDGETS.savedView;
  const viewId = $derived(widget.config?.viewId);

  // Same cache entry as the library's chips, so a view renamed or updated
  // there shows here.
  const viewsQuery = createApiQuery(() => ({
    key: keys.savedViews.all(),
    fetch: getSavedViews,
    enabled: !!viewId,
  }));
  const view = $derived(viewsQuery.data?.find((v) => v.id === viewId));

  interface Card {
    id: string;
    href: string;
    title: string;
    imageUrl: string | null;
  }

  /** The first page of the view's library, through that library's own list. */
  function loadCards(v: SavedViewDto): Promise<Card[]> {
    const filters = {
      query: v.filters.q,
      favorite: v.filters.favorite,
      loan: v.filters.loan,
      statuses: v.filters.statuses,
      sort: v.filters.sort,
      order: v.filters.order,
    };
    switch (v.domain) {
      case "MEDIA":
        return listLibrary({
          ...filters,
          sort: filters.sort as MediaSortKey,
          statuses: filters.statuses as MediaFilterStatus[] | undefined,
          types: v.filters.types,
          onMyServices: v.filters.onMyServices,
        }).then((r) =>
          r.items.map((e) => ({
            id: e.id,
            href: workPath({
              domain: "MEDIA",
              type: e.mediaItem.type,
              sourceId: e.mediaItem.sourceId,
            }),
            title: e.mediaItem.title,
            imageUrl: e.mediaItem.coverUrl,
          })),
        );
      case "GAMES":
        return listGames({
          ...filters,
          sort: filters.sort as GameSortKey,
          statuses: filters.statuses as GameFilterStatus[] | undefined,
          platforms: v.filters.platforms,
        }).then((r) =>
          r.items.map((e) => ({
            id: e.id,
            href: workPath({ domain: "GAMES", sourceId: e.game.sourceId }),
            title: e.game.title,
            imageUrl: e.game.coverUrl,
          })),
        );
      case "BOOKS":
        return listBooks({
          ...filters,
          sort: filters.sort as BookSortKey,
          statuses: filters.statuses as BookFilterStatus[] | undefined,
          freeToRead: v.filters.freeToRead,
        }).then((r) =>
          r.items.map((e) => ({
            id: e.id,
            href: workPath({ domain: "BOOKS", sourceId: e.book.sourceId }),
            title: e.book.title,
            imageUrl: e.book.coverUrl,
          })),
        );
      case "MUSIC":
        return listMusic({
          ...filters,
          sort: filters.sort as MusicSortKey,
          statuses: filters.statuses as MusicStatus[] | undefined,
          albumTypes: v.filters.albumTypes,
        }).then((r) =>
          r.items.map((e) => ({
            id: e.id,
            href: workPath({ domain: "MUSIC", sourceId: e.album.sourceId }),
            title: e.album.title,
            imageUrl: e.album.coverUrl,
          })),
        );
      case "PODCASTS":
        return listPodcasts({
          ...filters,
          sort: filters.sort as PodcastSortKey,
          statuses: filters.statuses as PodcastStatus[] | undefined,
        }).then((r) =>
          r.items.map((e) => ({
            id: e.id,
            href: workPath({
              domain: "PODCASTS",
              sourceId: e.podcast.sourceId,
            }),
            title: e.podcast.title,
            imageUrl: e.podcast.coverUrl,
          })),
        );
    }
  }

  const cardsQuery = createApiQuery(() => ({
    key: keys.savedViews.content(view?.id ?? "", view?.filters),
    fetch: () => loadCards(view!),
    enabled: !!view,
  }));
  const title = $derived(view?.name ?? def.title());
</script>

<WidgetShell
  icon={def.icon}
  {title}
  href={view ? savedViewHref(view) : undefined}
  linkLabel={m.home_saved_view_see_all()}>
  {#if !viewId}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {m.home_saved_view_unset()}
    </p>
  {:else if viewsQuery.data && !view}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {m.home_saved_view_missing()}
    </p>
  {:else if viewsQuery.error ?? cardsQuery.error}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {viewsQuery.error ?? cardsQuery.error}
    </p>
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={title}
      items={cardsQuery.data ?? []}
      keyOf={(card) => card.id}
      info={(card) => card}
      {size}
      loading={viewsQuery.loading || cardsQuery.loading}
      emptyArt="list"
      empty={m.home_saved_view_empty()}
      square={!!view && hasSquareCovers(view.domain)} />
  {/if}
</WidgetShell>
