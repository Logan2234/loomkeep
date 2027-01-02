import { ErrorCode } from "@loomkeep/shared/catalog";
import type {
  GameCompanyRole,
  PagedResult,
  StudioWorkOrder,
} from "@loomkeep/shared/contracts";
import { CreatorSource, StudioKind } from "@loomkeep/shared/contracts";
import type { EntryStatus } from "@loomkeep/shared/enums";
import { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { BookSagaService } from "../books/book-saga.service";
import { OpenLibraryProvider } from "../books/providers/open-library.provider";
import { AppException } from "../common/app.exception";
import { HOUR_MS } from "../common/date.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { GameSagaService } from "../games/game-saga.service";
import {
  IgdbProvider,
  LISTED_GAMES_PAGE,
  type ProviderGameCompany,
  type ProviderGameFranchise,
} from "../games/providers/igdb.provider";
import { MediaProgressService } from "../media/media-progress.service";
import { TmdbCreatorProvider } from "../media/providers/tmdb-creator.provider";
import { MusicArtistService } from "../music/music-artist.service";
import { MusicBrowseService } from "../music/music-browse.service";
import { AgeGateService } from "../users/age-gate.service";
import type { FranchisePageResponseDto } from "../work/dto/franchise-page-response.dto";
import type {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../work/dto/person-page-response.dto";
import type { StudioPageResponseDto } from "../work/dto/studio-page-response.dto";

// A filmography barely moves within a day; the viewer's statuses are read
// fresh on every request, outside this cache.
const PAGE_TTL_MS = 12 * HOUR_MS;
const PAGE_CACHE_SIZE = 500;

/** Creator pages: a person's works, each with the viewer's own status. */
@Injectable()
export class CreatorService {
  // Provider pages: people, studios, catalogue pages.
  private readonly pages = new ExpiringCache<unknown>(
    PAGE_TTL_MS,
    PAGE_CACHE_SIZE,
  );

  constructor(
    private readonly tmdbCreators: TmdbCreatorProvider,
    private readonly openLibrary: OpenLibraryProvider,
    private readonly igdb: IgdbProvider,
    private readonly library: MediaProgressService,
    private readonly bookSagas: BookSagaService,
    private readonly gameSagas: GameSagaService,
    private readonly ageGate: AgeGateService,
    private readonly musicArtists: MusicArtistService,
    private readonly musicBrowse: MusicBrowseService,
  ) {}

  async getPerson(
    userId: string,
    source: CreatorSource,
    id: string,
    lang?: string,
  ): Promise<PersonPageResponseDto> {
    if (source === CreatorSource.IGDB) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.CatalogNoPersonDetails,
        { source },
        `${source} has no person page`,
      );
    }

    const page = await this.cachedPerson(source, id, lang);
    const allIds = (match: (work: CreatorWorkResponseDto) => boolean) =>
      page.groups.flatMap((g) => g.works.filter(match).map((w) => w.sourceId));

    if (source === CreatorSource.OPEN_LIBRARY) {
      const books = await this.bookSagas.statusesBySourceId(userId, [
        ...new Set(allIds(() => true)),
      ]);
      return withStatuses(page, true, (work) => books.get(work.sourceId));
    }

    if (source === CreatorSource.MUSICBRAINZ) {
      const albums = await this.musicBrowse.statusesBySourceId(userId, [
        ...new Set(allIds(() => true)),
      ]);
      return withStatuses(page, true, (work) => albums.get(work.sourceId));
    }

    // TMDB films and series are separate id namespaces; a show is stored as
    // a series or an anime, the way TMDB classifies it.
    const ofType = (type: MediaType) =>
      this.statuses(
        userId,
        type,
        allIds((w) => w.type === type),
      );
    const [allowAdult, movies, series, anime] = await Promise.all([
      this.ageGate.allowsAdultContent(userId),
      ofType(MediaType.MOVIE),
      ofType(MediaType.SERIES),
      ofType(MediaType.ANIME),
    ]);
    const byType = { MOVIE: movies, SERIES: series, ANIME: anime };

    return withStatuses(page, allowAdult, (work) =>
      work.type ? byType[work.type].get(work.sourceId) : undefined,
    );
  }

  private statuses(
    userId: string,
    type: MediaType,
    ids: string[],
  ): Promise<Map<string, EntryStatus>> {
    if (ids.length === 0) return Promise.resolve(new Map());
    return this.library.statusesBySourceId(userId, CatalogSource.TMDB, type, [
      ...new Set(ids),
    ]);
  }

  private cachedPerson(
    source: CreatorSource,
    id: string,
    lang?: string,
  ): Promise<PersonPageResponseDto> {
    return this.cached(`person:${source}:${id}:${lang ?? ""}`, () => {
      switch (source) {
        case CreatorSource.OPEN_LIBRARY:
          return this.openLibrary.getAuthorPage(id, lang);
        case CreatorSource.MUSICBRAINZ:
          return this.musicArtists.getArtistPage(id, lang ?? "en");
        default:
          return this.tmdbCreators.getPersonPage(id, lang);
      }
    });
  }

  /** An author's identity alone, shown while their books are being read. */
  getAuthorProfile(id: string): Promise<PersonPageResponseDto> {
    return this.cached(`author:${id}`, () =>
      this.openLibrary.getAuthorProfile(id),
    );
  }

  /** A studio's identity, its most known titles with the viewer's statuses. */
  async getStudio(
    userId: string,
    source: CreatorSource,
    kind: StudioKind,
    id: string,
    lang?: string,
  ): Promise<StudioPageResponseDto> {
    assertStudio(source, kind);

    if (source === CreatorSource.IGDB) {
      const allowAdult = await this.ageGate.allowsAdultContent(userId);
      const { page } = await this.gameCompany(id, allowAdult);
      return {
        ...page,
        knownFor: await this.withGameStatuses(userId, page.knownFor),
      };
    }

    const page = await this.cached(
      `studio:${source}:${kind}:${id}:${lang ?? ""}`,
      () => this.tmdbCreators.getStudioPage(kind, id, lang),
    );
    return {
      ...page,
      knownFor: await this.withMediaStatuses(userId, page.knownFor),
    };
  }

  /** One page of a studio's films or series, with the viewer's statuses. */
  async getStudioWorks(
    userId: string,
    source: CreatorSource,
    kind: StudioKind,
    id: string,
    query: { type: MediaType; order: StudioWorkOrder; page: number },
    lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    assertStudio(source, kind);
    const { type, order, page } = query;
    const result = await this.cached(
      `works:${source}:${kind}:${id}:${type}:${order}:${page}:${lang ?? ""}`,
      () => this.tmdbCreators.getStudioWorks(kind, id, type, order, page, lang),
    );
    return {
      ...result,
      items: await this.withMediaStatuses(userId, result.items),
    };
  }

  /** One page of the games an IGDB company developed or published, with the viewer's statuses. */
  async getGameCompanyGames(
    userId: string,
    id: string,
    query: { role: GameCompanyRole; order: StudioWorkOrder; page: number },
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    const { role, order, page } = query;
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    const company = await this.gameCompany(id, allowAdult);
    const total =
      role === "DEVELOPED"
        ? company.page.developedCount
        : company.page.publishedCount;
    const offset = (page - 1) * LISTED_GAMES_PAGE;
    const items = await this.cached(
      `works:igdb:${id}:${role}:${order}:${page}:${allowAdult}`,
      () =>
        this.igdb.getGamesByIds(
          company.gameIds[role],
          order,
          { offset, limit: LISTED_GAMES_PAGE },
          allowAdult,
        ),
    );
    return {
      items: await this.withGameStatuses(userId, items),
      hasMore: offset + items.length < total,
      total,
    };
  }

  /** A game franchise's identity and its best known games, with the viewer's statuses. */
  async getFranchise(
    userId: string,
    source: CreatorSource,
    id: string,
  ): Promise<FranchisePageResponseDto> {
    assertFranchiseSource(source);
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    const { page } = await this.gameFranchise(id, allowAdult);
    return {
      ...page,
      knownFor: await this.withGameStatuses(userId, page.knownFor),
    };
  }

  /** One page of a game franchise's games, with the viewer's statuses. */
  async getFranchiseGames(
    userId: string,
    source: CreatorSource,
    id: string,
    query: { order: StudioWorkOrder; page: number },
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    assertFranchiseSource(source);
    const { order, page } = query;
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    const franchise = await this.gameFranchise(id, allowAdult);
    const offset = (page - 1) * LISTED_GAMES_PAGE;
    const items = await this.cached(
      `franchise-games:igdb:${id}:${order}:${page}:${allowAdult}`,
      () =>
        this.igdb.getGamesByIds(
          franchise.gameIds,
          order,
          { offset, limit: LISTED_GAMES_PAGE },
          allowAdult,
        ),
    );
    return {
      items: await this.withGameStatuses(userId, items),
      hasMore: offset + items.length < franchise.page.gameCount,
      total: franchise.page.gameCount,
    };
  }

  private gameFranchise(
    id: string,
    allowAdult: boolean,
  ): Promise<ProviderGameFranchise> {
    return this.cached(`franchise:igdb:${id}:${allowAdult}`, () =>
      this.igdb.getFranchisePage(id, allowAdult),
    );
  }

  // IGDB filters adult games itself, so each variant of the list is cached.
  private gameCompany(
    id: string,
    allowAdult: boolean,
  ): Promise<ProviderGameCompany> {
    return this.cached(`studio:igdb:${id}:${allowAdult}`, () =>
      this.igdb.getCompanyPage(id, allowAdult),
    );
  }

  private async withGameStatuses(
    userId: string,
    works: CreatorWorkResponseDto[],
  ): Promise<CreatorWorkResponseDto[]> {
    const statuses = await this.gameSagas.statusesBySourceId(
      userId,
      works.map((w) => w.sourceId),
    );
    return works.map((work) => ({
      ...work,
      status: statuses.get(work.sourceId) ?? null,
    }));
  }

  private async withMediaStatuses(
    userId: string,
    works: CreatorWorkResponseDto[],
  ): Promise<CreatorWorkResponseDto[]> {
    const idsOf = (type: MediaType) =>
      works.filter((w) => w.type === type).map((w) => w.sourceId);
    const [movies, series] = await Promise.all([
      this.statuses(userId, MediaType.MOVIE, idsOf(MediaType.MOVIE)),
      this.statuses(userId, MediaType.SERIES, idsOf(MediaType.SERIES)),
    ]);
    return works.map((work) => ({
      ...work,
      status:
        (work.type === MediaType.MOVIE ? movies : series).get(work.sourceId) ??
        null,
    }));
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    return this.pages.getOrLoad(key, load) as Promise<T>;
  }
}

/** The cached page with the viewer's statuses, adult works left out unless allowed. */
function withStatuses(
  page: PersonPageResponseDto,
  allowAdult: boolean,
  statusOf: (
    work: CreatorWorkResponseDto,
  ) => CreatorWorkResponseDto["status"] | undefined,
): PersonPageResponseDto {
  return {
    ...page,
    groups: page.groups
      .map((group) => ({
        ...group,
        works: group.works
          .filter((work) => allowAdult || !work.isAdult)
          .map((work) => ({ ...work, status: statusOf(work) ?? null })),
      }))
      .filter((group) => group.works.length > 0),
  };
}

/** Production companies and networks come from TMDB, game companies from IGDB. */
function assertStudio(source: CreatorSource, kind: StudioKind): void {
  const known =
    source === CreatorSource.TMDB ||
    (source === CreatorSource.IGDB && kind === StudioKind.COMPANY);

  if (!known) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.CatalogNoPersonDetails,
      { source },
      `${source} has no studio page`,
    );
  }
}

/** Game franchises come from IGDB only. */
function assertFranchiseSource(source: CreatorSource): void {
  if (source !== CreatorSource.IGDB) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.CatalogNoPersonDetails,
      { source },
      `${source} has no franchise page`,
    );
  }
}
