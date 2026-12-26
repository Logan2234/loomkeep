<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type {
    HomeWidgetBody,
    PileSummaryDto,
    SavedViewDto,
  } from "#lib/api/generated/contracts.js";
  import {
    getBooksPile,
    getGamesPile,
    getLibraryPile,
    getMusicPile,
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
  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import PosterRail from "../PosterRail.svelte";
  import { formatHours } from "#lib/ui/format.js";
  import { PILE_ENTRIES, pileTile } from "#lib/library/pile.js";
  import { stepShort } from "./media";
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
    /** What it takes, or what is left of it: the V2 only. */
    detail?: string;
  }

  interface Content {
    cards: Card[];
    total: number | undefined;
    /** What the whole view asks for, as its library's header says it. */
    pile: PileSummaryDto | null;
  }

  async function content<F, E>(
    list: (filters: F) => Promise<{ items: E[]; total?: number }>,
    pileOf: ((filters: F) => Promise<PileSummaryDto>) | null,
    filters: F,
    card: (entry: E) => Card,
  ): Promise<Content> {
    const [page, pile] = await Promise.all([
      list(filters),
      // Only the V2 says it, and the works show without it.
      pileOf && isUiV2() ? pileOf(filters).catch(() => null) : null,
    ]);
    return { cards: page.items.map(card), total: page.total, pile };
  }

  /** The first page of the view's library, through that library's own list. */
  async function loadContent(v: SavedViewDto): Promise<Content> {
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
        return content(
          listLibrary,
          getLibraryPile,
          {
            ...filters,
            sort: filters.sort as MediaSortKey,
            statuses: filters.statuses as MediaFilterStatus[] | undefined,
            types: v.filters.types,
            onMyServices: v.filters.onMyServices,
          },
          (e) => ({
            id: e.id,
            href: workPath({
              domain: "MEDIA",
              type: e.mediaItem.type,
              sourceId: e.mediaItem.sourceId,
            }),
            title: e.mediaItem.title,
            imageUrl: e.mediaItem.coverUrl,
            detail: stepShort(e),
          }),
        );
      case "GAMES":
        return content(
          listGames,
          getGamesPile,
          {
            ...filters,
            sort: filters.sort as GameSortKey,
            statuses: filters.statuses as GameFilterStatus[] | undefined,
            platforms: v.filters.platforms,
          },
          (e) => ({
            id: e.id,
            href: workPath({ domain: "GAMES", sourceId: e.game.sourceId }),
            title: e.game.title,
            imageUrl: e.game.coverUrl,
            detail: e.usualPlaytimeMinutes
              ? m.home_time_ahead({ time: formatHours(e.usualPlaytimeMinutes) })
              : undefined,
          }),
        );
      case "BOOKS":
        return content(
          listBooks,
          getBooksPile,
          {
            ...filters,
            sort: filters.sort as BookSortKey,
            statuses: filters.statuses as BookFilterStatus[] | undefined,
            freeToRead: v.filters.freeToRead,
          },
          (e) => ({
            id: e.id,
            href: workPath({ domain: "BOOKS", sourceId: e.book.sourceId }),
            title: e.book.title,
            imageUrl: e.book.coverUrl,
            detail: e.book.authors[0],
          }),
        );
      case "MUSIC":
        return content(
          listMusic,
          getMusicPile,
          {
            ...filters,
            sort: filters.sort as MusicSortKey,
            statuses: filters.statuses as MusicStatus[] | undefined,
            albumTypes: v.filters.albumTypes,
          },
          (e) => ({
            id: e.id,
            href: workPath({ domain: "MUSIC", sourceId: e.album.sourceId }),
            title: e.album.title,
            imageUrl: e.album.coverUrl,
            detail: e.album.artists[0],
          }),
        );
      case "PODCASTS":
        return content(
          listPodcasts,
          null,
          {
            ...filters,
            sort: filters.sort as PodcastSortKey,
            statuses: filters.statuses as PodcastStatus[] | undefined,
          },
          (e) => ({
            id: e.id,
            href: workPath({
              domain: "PODCASTS",
              sourceId: e.podcast.sourceId,
            }),
            title: e.podcast.title,
            imageUrl: e.podcast.coverUrl,
            detail: e.podcast.author ?? undefined,
          }),
        );
    }
  }

  const contentQuery = createApiQuery(() => ({
    key: keys.savedViews.content(view?.id ?? "", view?.filters),
    fetch: () => loadContent(view!),
    enabled: !!view,
  }));
  const summary = $derived.by(() => {
    const data = contentQuery.data;
    if (!isUiV2() || !view || !data?.total) return undefined;
    const works =
      view.domain === "PODCASTS"
        ? data.total > 1
          ? m.podcast_library_count_many({ count: data.total })
          : m.podcast_library_count_one({ count: data.total })
        : PILE_ENTRIES[view.domain](data.total);
    const time =
      data.pile?.amount && view.domain !== "PODCASTS"
        ? pileTile(view.domain, data.pile)
        : null;
    return time && size.width >= 340
      ? m.home_view_count_time({ works, time: `${time.value}${time.unit}` })
      : works;
  });
  const title = $derived(view?.name ?? def.title());
</script>

<WidgetShell
  icon={def.icon}
  {title}
  href={view ? savedViewHref(view) : undefined}
  tag={summary}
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
  {:else if viewsQuery.error ?? contentQuery.error}
    <p
      class="text-dim flex h-full items-center justify-center text-center text-sm">
      {viewsQuery.error ?? contentQuery.error}
    </p>
  {:else if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={title}
      items={contentQuery.data?.cards ?? []}
      keyOf={(card) => card.id}
      itemOf={(card) => card}
      {size}
      loading={viewsQuery.loading || contentQuery.loading}
      emptyArt="list"
      empty={m.home_saved_view_empty()}
      square={!!view && hasSquareCovers(view.domain)} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={title}
      items={contentQuery.data?.cards ?? []}
      keyOf={(card) => card.id}
      info={(card) => card}
      {size}
      loading={viewsQuery.loading || contentQuery.loading}
      emptyArt="list"
      empty={m.home_saved_view_empty()}
      square={!!view && hasSquareCovers(view.domain)} />
  {/if}
</WidgetShell>
