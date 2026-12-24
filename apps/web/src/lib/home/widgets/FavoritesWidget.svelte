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
  import PosterRail from "../PosterRail.svelte";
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
    addedAt: string;
  }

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
  const loading = $derived(
    favorites.length === 0 &&
      queries.some((q, i) => shows(FAVORITE_DOMAINS[i]) && q.loading),
  );
</script>

<WidgetShell icon={def.icon} title={def.title()}>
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
</WidgetShell>
