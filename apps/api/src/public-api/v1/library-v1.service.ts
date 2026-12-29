import type { Locale } from "@loomkeep/shared/catalog";
import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { type SortOrder } from "@loomkeep/shared/contracts";
import {
  BookStatus,
  EntryStatus,
  GameStatus,
  MusicStatus,
  PodcastStatus,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BookBrowseService } from "../../books/book-browse.service";
import { AppException } from "../../common/app.exception";
import { compareTitles, timeMs } from "../../common/sort.util";
import { primaryWebOrigin } from "../../common/web-origin.util";
import { GameBrowseService } from "../../games/game-browse.service";
import { CalendarService } from "../../library/calendar.service";
import { MediaBrowseService } from "../../media/media-browse.service";
import { MusicBrowseService } from "../../music/music-browse.service";
import type { PodcastEntryResponseDto } from "../../podcasts/dto/podcast-entry-response.dto";
import { PodcastLibraryService } from "../../podcasts/podcast-library.service";
import { episodeProgress } from "../../podcasts/podcast-listens.queries";
import { PrismaService } from "../../prisma/prisma.service";
import { DomainGateService } from "../../users/domain-gate.service";
import type { ListEntriesFilters } from "../../work/entry-lifecycle.util";
import {
  bucketizeBookStatus,
  bucketizeEntryStatus,
  bucketizeGameStatus,
  bucketizeMusicStatus,
  bucketizePodcastStatus,
} from "../../work/status-bucket.util";
import {
  API_V1_DOMAINS,
  type ApiV1Domain,
  type ApiV1LibrarySort,
  type ApiV1Phase,
} from "./api-v1.types";
import type { ApiV1CalendarEpisodeResponseDto } from "./dto/api-v1-calendar-episode-response.dto";
import type { ApiV1LibraryEntryResponseDto } from "./dto/api-v1-library-entry-response.dto";
import {
  fromBookEntry,
  fromGameEntry,
  fromMediaEntry,
  fromMusicEntry,
  fromPodcastEntry,
  mediaWork,
} from "./v1.mapper";
import { WorkTitlesService } from "./work-titles.service";

export interface LibraryV1Query {
  domain?: ApiV1Domain;
  phases?: ApiV1Phase[];
  favorite?: boolean;
  sort: ApiV1LibrarySort;
  order: SortOrder;
  page: number;
  limit: number;
  lang?: Locale;
}

// Each domain's statuses and how they normalise, so a phase filter can be
// turned back into the statuses each domain's own list understands.
const NATIVE_STATUSES: {
  [D in ApiV1Domain]: { statuses: string[]; phase: (s: string) => ApiV1Phase };
} = {
  MEDIA: {
    statuses: Object.values(EntryStatus),
    phase: (s) => bucketizeEntryStatus(s as EntryStatus),
  },
  GAMES: {
    statuses: Object.values(GameStatus),
    phase: (s) => bucketizeGameStatus(s as GameStatus),
  },
  BOOKS: {
    statuses: Object.values(BookStatus),
    phase: (s) => bucketizeBookStatus(s as BookStatus),
  },
  MUSIC: {
    statuses: Object.values(MusicStatus),
    phase: (s) => bucketizeMusicStatus(s as MusicStatus),
  },
  PODCASTS: {
    statuses: Object.values(PodcastStatus),
    phase: (s) => bucketizePodcastStatus(s as PodcastStatus),
  },
};

@Injectable()
export class LibraryV1Service {
  private readonly webOrigin: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly domainGate: DomainGateService,
    private readonly mediaBrowse: MediaBrowseService,
    private readonly gameBrowse: GameBrowseService,
    private readonly bookBrowse: BookBrowseService,
    private readonly musicBrowse: MusicBrowseService,
    private readonly podcastLibrary: PodcastLibraryService,
    private readonly titles: WorkTitlesService,
    private readonly calendarService: CalendarService,
  ) {
    this.webOrigin = webOriginOf(config);
  }

  /**
   * One domain pages through that domain's own list. Across domains, each
   * list is read up to the requested page and the results merged with the
   * same ordering rules — deep pages cost more, which is what `/export` is
   * for.
   */
  async list(
    userId: string,
    query: LibraryV1Query,
  ): Promise<PagedResult<ApiV1LibraryEntryResponseDto>> {
    const domains = await this.domainsFor(userId, query.domain);
    const lang = await this.titles.languageFor(userId, query.lang);
    const single = domains.length === 1;
    const window = query.page * query.limit;

    const pages = await Promise.all(
      domains.map((domain) => {
        const statuses = statusesFor(domain, query.phases);

        if (statuses?.length === 0) {
          return { items: [], total: 0, hasMore: false };
        }

        return this.listDomain(userId, domain, {
          statuses,
          favorite: query.favorite,
          sort: query.sort,
          order: query.order,
          lang,
          page: single ? query.page : 1,
          limit: single ? query.limit : window,
        });
      }),
    );

    if (single) return pages[0];

    const total = pages.reduce((sum, page) => sum + (page.total ?? 0), 0);
    const offset = (query.page - 1) * query.limit;
    const merged = pages
      .flatMap((page) => page.items)
      .sort((a, b) => {
        const c = compareEntries(query.sort, a, b, lang);
        return query.order === "asc" ? -c : c;
      });
    return {
      items: merged.slice(offset, offset + query.limit),
      total,
      hasMore: offset + query.limit < total,
    };
  }

  async get(
    userId: string,
    id: string,
    lang: Locale | undefined,
  ): Promise<ApiV1LibraryEntryResponseDto> {
    const entry = await this.entryOf(userId, id);
    await this.titles.translateWorks(
      await this.titles.languageFor(userId, lang),
      [entry.work],
    );
    return entry;
  }

  /** The domains a cross-domain read covers: one asked for, else every enabled one. */
  async domainsFor(
    userId: string,
    domain: ApiV1Domain | undefined,
  ): Promise<ApiV1Domain[]> {
    const enabled = await this.enabledDomains(userId);

    if (domain && !enabled.includes(domain)) {
      await this.domainGate.assertEnabled(userId, domain);
    }

    return domain ? [domain] : enabled;
  }

  /** Which domain a library entry id belongs to; 404 when it isn't the caller's. */
  async entryDomain(userId: string, id: string): Promise<ApiV1Domain> {
    const where = { id, userId };
    const [media, game, book, album, podcast] = await Promise.all([
      this.prisma.mediaEntry.findFirst({ where, select: { id: true } }),
      this.prisma.gameEntry.findFirst({ where, select: { id: true } }),
      this.prisma.bookEntry.findFirst({ where, select: { id: true } }),
      this.prisma.musicEntry.findFirst({ where, select: { id: true } }),
      this.prisma.podcastEntry.findFirst({ where, select: { id: true } }),
    ]);
    const domain: ApiV1Domain | null = media
      ? "MEDIA"
      : game
        ? "GAMES"
        : book
          ? "BOOKS"
          : album
            ? "MUSIC"
            : podcast
              ? "PODCASTS"
              : null;

    if (!domain || !(await this.enabledDomains(userId)).includes(domain)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryEntryNotFound,
      );
    }

    return domain;
  }

  private async entryOf(
    userId: string,
    id: string,
  ): Promise<ApiV1LibraryEntryResponseDto> {
    switch (await this.entryDomain(userId, id)) {
      case "MEDIA":
        return fromMediaEntry(
          await this.mediaBrowse.getEntry(userId, id),
          this.webOrigin,
        );
      case "GAMES":
        return fromGameEntry(
          await this.gameBrowse.getEntry(userId, id),
          this.webOrigin,
        );
      case "BOOKS":
        return fromBookEntry(
          await this.bookBrowse.getEntry(userId, id),
          this.webOrigin,
        );
      case "MUSIC":
        return fromMusicEntry(
          await this.musicBrowse.getEntry(userId, id),
          this.webOrigin,
        );

      case "PODCASTS": {
        const [entry] = await this.podcastEntries(userId, [
          await this.podcastLibrary.getEntry(userId, id),
        ]);
        return entry;
      }
    }
  }

  /** Upcoming episodes of the shows being followed, today included. */
  async calendar(
    userId: string,
    days: number,
    lang: Locale | undefined,
  ): Promise<ApiV1CalendarEpisodeResponseDto[]> {
    await this.domainGate.assertEnabled(userId, "MEDIA");
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() + days);

    const episodes = (await this.calendarService.getCalendar(userId))
      .filter((episode) => new Date(episode.airDate) < end)
      .flatMap((episode) =>
        episode.seasonNumber === null ||
        episode.episodeNumber === null ||
        !episode.mediaItem
          ? []
          : [
              {
                airDate: episode.airDate,
                seasonNumber: episode.seasonNumber,
                episodeNumber: episode.episodeNumber,
                episodeTitle: episode.episodeTitle,
                episodesBehind: episode.episodesBehind,
                work: mediaWork(episode.mediaItem, this.webOrigin),
              },
            ],
      );
    await this.titles.translateWorks(
      await this.titles.languageFor(userId, lang),
      episodes.map((episode) => episode.work),
    );
    return episodes;
  }

  private async enabledDomains(userId: string): Promise<ApiV1Domain[]> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    return API_V1_DOMAINS.filter((domain) => enabled.includes(domain));
  }

  private async listDomain(
    userId: string,
    domain: ApiV1Domain,
    filters: ListEntriesFilters,
  ): Promise<PagedResult<ApiV1LibraryEntryResponseDto>> {
    const map = <T>(
      page: PagedResult<T>,
      to: (item: T, webOrigin: string) => ApiV1LibraryEntryResponseDto,
    ) => ({
      ...page,
      items: page.items.map((item) => to(item, this.webOrigin)),
    });

    switch (domain) {
      case "MEDIA":
        return map(
          await this.mediaBrowse.listEntries(userId, filters),
          fromMediaEntry,
        );
      case "GAMES":
        return map(
          await this.gameBrowse.listEntries(userId, filters),
          fromGameEntry,
        );
      case "BOOKS":
        return map(
          await this.bookBrowse.listEntries(userId, filters),
          fromBookEntry,
        );
      case "MUSIC":
        return map(
          await this.musicBrowse.listEntries(userId, filters),
          fromMusicEntry,
        );

      case "PODCASTS": {
        const page = await this.podcastLibrary.listEntries(userId, filters);
        return {
          ...page,
          items: await this.podcastEntries(userId, page.items),
        };
      }
    }
  }

  private async podcastEntries(
    userId: string,
    entries: PodcastEntryResponseDto[],
  ): Promise<ApiV1LibraryEntryResponseDto[]> {
    const progress = await episodeProgress(
      this.prisma,
      userId,
      entries.map((entry) => entry.podcast.id),
    );
    return entries.map((entry) =>
      fromPodcastEntry(entry, progress.get(entry.podcast.id), this.webOrigin),
    );
  }
}

/** Undefined means "no filter"; an empty array means no status of that domain matches. */
export function statusesFor(
  domain: ApiV1Domain,
  phases: ApiV1Phase[] | undefined,
): string[] | undefined {
  if (!phases?.length) return undefined;
  const { statuses, phase } = NATIVE_STATUSES[domain];
  return statuses.filter((status) => phases.includes(phase(status)));
}

/** Same natural order as each domain's own list, so a merge keeps it. */
export function compareEntries(
  sort: ApiV1LibrarySort,
  a: ApiV1LibraryEntryResponseDto,
  b: ApiV1LibraryEntryResponseDto,
  locale?: string,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.work.title, b.work.title, locale);
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "added":
      return b.addedAt.localeCompare(a.addedAt);
  }
}

export function webOriginOf(config: ConfigService): string {
  return primaryWebOrigin(config.get<string>("WEB_ORIGIN"));
}
