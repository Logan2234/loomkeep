import type { PagedResult } from "@loomkeep/shared/contracts";
import { Injectable } from "@nestjs/common";
import type { DiscoverItemResponseDto } from "./dto/discover-item-response.dto";
import {
  DISCOVER_SHELVES,
  type DiscoverResponseDto,
  type DiscoverShelf,
} from "./dto/discover-response.dto";
import type { WatchProviderResponseDto } from "./dto/watch-provider-response.dto";
import { MediaProgressService } from "./media-progress.service";
import { TmdbProvider, type DiscoverPage } from "./providers/tmdb.provider";

/** The search page's discovery shelves, from TMDB, for the user's services. */
@Injectable()
export class MediaDiscoverService {
  constructor(
    private readonly tmdb: TmdbProvider,
    private readonly progress: MediaProgressService,
  ) {}

  async shelves(
    userId: string,
    acceptLanguage?: string,
  ): Promise<DiscoverResponseDto> {
    const { region, services } = await this.services(userId, acceptLanguage);
    const hasServices = services.length > 0;
    return {
      region,
      hasServices,
      shelves: hasServices ? [...DISCOVER_SHELVES] : ["cinema", "trending"],
    };
  }

  async shelf(
    userId: string,
    shelf: DiscoverShelf,
    page: number,
    lang?: string,
    acceptLanguage?: string,
  ): Promise<PagedResult<DiscoverItemResponseDto>> {
    const { region, services } = await this.services(userId, acceptLanguage);

    switch (shelf) {
      case "cinema":
        return withoutProvider(await this.tmdb.nowPlaying(region, page, lang));
      case "trending":
        return withoutProvider(await this.tmdb.trendingPage(page, lang));
      case "new":
      case "popular":
        return this.onServices(
          services,
          region,
          shelf === "new" ? "recent" : "older",
          page,
          lang,
        );
    }
  }

  /**
   * The user's services listed in their country, in the order they picked
   * them: a title two of them include shows the first one's logo.
   */
  private async services(
    userId: string,
    acceptLanguage?: string,
  ): Promise<{ region: string; services: WatchProviderResponseDto[] }> {
    const mine = await this.progress.myServices(userId, acceptLanguage);
    const listed = new Map(
      (await this.tmdb.listWatchProviders(mine.region)).map((p) => [p.id, p]),
    );
    return {
      region: mine.region,
      services: mine.providerIds.flatMap((id) => listed.get(id) ?? []),
    };
  }

  /**
   * TMDB doesn't say which of several services matched a title, so each is
   * asked on its own (pages cached per service), then merged by popularity.
   * Page n merges each service's page n.
   */
  private async onServices(
    services: WatchProviderResponseDto[],
    region: string,
    window: "recent" | "older",
    page: number,
    lang?: string,
  ): Promise<PagedResult<DiscoverItemResponseDto>> {
    const pages = await Promise.all(
      services.flatMap((service) =>
        (["movie", "tv"] as const).map(async (kind) => ({
          service,
          kind,
          page: await this.tmdb.discoverOnService(
            kind,
            service.id,
            region,
            window,
            page,
            lang,
          ),
        })),
      ),
    );

    // TMDB scores series far above films: each kind is ranked on its own,
    // then the two alternate.
    const ranked = (kind: "movie" | "tv") => {
      const merged = new Map<
        string,
        DiscoverItemResponseDto & { popularity: number }
      >();

      for (const result of pages.filter((p) => p.kind === kind)) {
        for (const item of result.page.items) {
          const key = `${item.type}:${item.sourceId}`;

          if (!merged.has(key)) {
            merged.set(key, { ...item, provider: result.service });
          }
        }
      }

      return [...merged.values()]
        .sort((a, b) => b.popularity - a.popularity)
        .map(({ popularity: _, ...item }) => item);
    };

    return {
      items: alternate(ranked("movie"), ranked("tv")),
      hasMore: pages.some((p) => p.page.hasMore),
    };
  }
}

function withoutProvider(
  page: DiscoverPage,
): PagedResult<DiscoverItemResponseDto> {
  return {
    items: page.items.map(({ popularity: _, ...item }) => ({
      ...item,
      provider: null,
    })),
    hasMore: page.hasMore,
  };
}

function alternate<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];

  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }

  return out;
}
