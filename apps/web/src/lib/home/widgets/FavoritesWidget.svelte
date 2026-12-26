<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import {
    listBooks,
    listGames,
    listLibrary,
    listMusic,
    listPodcasts,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import type { BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { Domain } from "@loomkeep/shared/enums";
  import CoverShelf from "../CoverShelf.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { bodyOf } from "#lib/home/sizing.js";
  import Poster from "#lib/work/Poster.svelte";
  import { hasSquareCovers } from "#lib/constants/domains.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
  import PosterRail from "../PosterRail.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import WidgetShell from "../WidgetShell.svelte";
  import { widgetDomains } from "./domains";
  import { mediaHref } from "./media";

  let { widget, size }: { widget: HomeWidgetBody; size: BoxSize } = $props();

  const picked = $derived(widgetDomains(widget));
  const shows = (domain: Domain) =>
    !!auth.user &&
    isDomainEnabled(domain) &&
    (!picked || picked.includes(domain));

  const def = HOME_WIDGETS.favorites;

  interface Favorite {
    id: string;
    href: string;
    title: string;
    imageUrl: string | null;
    domain: Domain;
    kind: string;
    addedAt: string;
  }

  const KINDS = {
    GAMES: m.home_kind_game(),
    BOOKS: m.common_Book(),
    MUSIC: m.home_kind_album(),
    PODCASTS: m.home_kind_podcast(),
  };

  // One query per enabled domain, each failing on its own.
  const mediaQuery = createApiQuery(() => ({
    key: keys.home.favorites(Domain.MEDIA),
    fetch: () =>
      listLibrary({ favorite: true }).then((r) =>
        r.items.map((e): Favorite => ({
          id: e.id,
          href: mediaHref(e.mediaItem),
          title: e.mediaItem.title,
          imageUrl: e.mediaItem.coverUrl,
          domain: Domain.MEDIA,
          kind: MEDIA_TYPE_LABEL[e.mediaItem.type],
          addedAt: e.createdAt,
        })),
      ),
    enabled: shows(Domain.MEDIA),
  }));
  const gamesQuery = createApiQuery(() => ({
    key: keys.home.favorites(Domain.GAMES),
    fetch: () =>
      listGames({ favorite: true }).then((r) =>
        r.items.map((e): Favorite => ({
          id: e.id,
          href: workPath({ domain: "GAMES", sourceId: e.game.sourceId }),
          title: e.game.title,
          imageUrl: e.game.coverUrl,
          domain: Domain.GAMES,
          kind: KINDS.GAMES,
          addedAt: e.createdAt,
        })),
      ),
    enabled: shows(Domain.GAMES),
  }));
  const booksQuery = createApiQuery(() => ({
    key: keys.home.favorites(Domain.BOOKS),
    fetch: () =>
      listBooks({ favorite: true }).then((r) =>
        r.items.map((e): Favorite => ({
          id: e.id,
          href: workPath({ domain: "BOOKS", sourceId: e.book.sourceId }),
          title: e.book.title,
          imageUrl: e.book.coverUrl,
          domain: Domain.BOOKS,
          kind: KINDS.BOOKS,
          addedAt: e.createdAt,
        })),
      ),
    enabled: shows(Domain.BOOKS),
  }));
  const musicQuery = createApiQuery(() => ({
    key: keys.home.favorites(Domain.MUSIC),
    fetch: () =>
      listMusic({ favorite: true }).then((r) =>
        r.items.map((e): Favorite => ({
          id: e.id,
          href: workPath({ domain: "MUSIC", sourceId: e.album.sourceId }),
          title: e.album.title,
          imageUrl: e.album.coverUrl,
          domain: Domain.MUSIC,
          kind: KINDS.MUSIC,
          addedAt: e.createdAt,
        })),
      ),
    enabled: shows(Domain.MUSIC),
  }));

  const podcastsQuery = createApiQuery(() => ({
    key: keys.home.favorites(Domain.PODCASTS),
    fetch: () =>
      listPodcasts({ favorite: true }).then((r) =>
        r.items.map((e): Favorite => ({
          id: e.id,
          href: workPath({ domain: "PODCASTS", sourceId: e.podcast.sourceId }),
          title: e.podcast.title,
          imageUrl: e.podcast.coverUrl,
          domain: Domain.PODCASTS,
          kind: KINDS.PODCASTS,
          addedAt: e.createdAt,
        })),
      ),
    enabled: shows(Domain.PODCASTS),
  }));

  const queries = [
    mediaQuery,
    gamesQuery,
    booksQuery,
    musicQuery,
    podcastsQuery,
  ];
  const FAVORITE_DOMAINS = [
    Domain.MEDIA,
    Domain.GAMES,
    Domain.BOOKS,
    Domain.MUSIC,
    Domain.PODCASTS,
  ];
  // Every domain mixed, the most recently added first.
  const favorites = $derived(
    queries
      .filter((_, i) => shows(FAVORITE_DOMAINS[i]))
      .flatMap((q) => q.data ?? [])
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
  );
  const count = $derived(favorites.length);

  // Narrow, a mosaic says more than three rows: as many covers as fit, and how
  // many there are.
  const body = $derived(bodyOf(size));
  const mosaic = $derived(
    isUiV2() && !widget.config?.display && body.width < 240,
  );
  const COLUMNS = 4;
  const tile = $derived((body.width - (COLUMNS - 1) * 8) / COLUMNS);
  const tiles = $derived(
    COLUMNS * Math.max(1, Math.floor((body.height + 8) / (tile * 1.5 + 8))),
  );
  const loading = $derived(
    favorites.length === 0 &&
      queries.some((q, i) => shows(FAVORITE_DOMAINS[i]) && q.loading),
  );
</script>

<WidgetShell
  icon={def.icon}
  title={def.title()}
  tag={isUiV2() && count > 0 ? formatNumber(count) : undefined}>
  {#if mosaic && !loading && count > 0}
    <ul class="grid grid-cols-4 items-end gap-2">
      {#each favorites.slice(0, tiles) as work (work.id)}
        <li>
          <a
            href={work.href}
            aria-label={work.title}
            title={work.title}
            class="block overflow-hidden rounded-lg transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none">
            <Poster
              src={work.imageUrl}
              title={work.title}
              alt=""
              square={hasSquareCovers(work.domain)} />
          </a>
        </li>
      {/each}
    </ul>
  {:else if isUiV2()}
    <CoverShelf
      display={widget.config?.display}
      label={def.title()}
      items={favorites}
      keyOf={(f) => f.id}
      itemOf={(f) => ({
        href: f.href,
        title: f.title,
        imageUrl: f.imageUrl,
        detail: f.kind,
        square: hasSquareCovers(f.domain),
      })}
      {size}
      {loading}
      emptyArt="star"
      empty={m.home_favorites_empty()} />
  {:else}
    <PosterRail
      display={widget.config?.display}
      label={def.title()}
      items={favorites}
      keyOf={(f) => f.id}
      info={(f) => ({ href: f.href, title: f.title, imageUrl: f.imageUrl })}
      {size}
      {loading}
      emptyArt="star"
      empty={m.home_favorites_empty()} />
  {/if}
</WidgetShell>
