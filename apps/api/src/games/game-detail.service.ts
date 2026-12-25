import { type GameSource, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { utcDateKey } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import { isItemUpcoming } from "../work/release-date.util";
import type { GameDetailResponseDto } from "./dto/game-detail-response.dto";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import { ENTRY_INCLUDE, toEntryDto } from "./game-entry.mapper";
import { GameItemService } from "./game-item.service";

/**
 * The game page: the catalogue's details and the user's entry in one call.
 */
@Injectable()
export class GameDetailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gameItemService: GameItemService,
    private readonly ageGate: AgeGateService,
    private readonly reviews: ReviewService,
  ) {}

  /**
   * Game detail page: catalogue metadata + the user's library state in one
   * call. Served from the cache when the game is already persisted, otherwise
   * fetched live (persisting nothing — a previewed game must not enter the
   * on-demand cache).
   */
  async getGameDetail(
    userId: string,
    source: GameSource,
    sourceId: string,
  ): Promise<GameDetailResponseDto> {
    const details = await this.gameItemService.getLiveDetails(source, sourceId);
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    this.ageGate.assertAdultAllowed(details.isAdult, allowAdult);

    details.similarGames = filterAdultContent(details.similarGames, allowAdult);
    details.franchises = details.franchises.map((franchise) => ({
      ...franchise,
      games: filterAdultContent(franchise.games, allowAdult),
    }));
    details.otherVersions = filterAdultContent(
      details.otherVersions,
      allowAdult,
    );

    const ref = await this.prisma.gameExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
    });

    return {
      ...details,
      commentTargetId: ref?.gameItemId ?? null,
      entry: ref ? await this.entryFor(userId, ref.gameItemId) : null,
    };
  }

  /**
   * The page's first paint for a game the instance already stores, without
   * calling IGDB (see BookLibraryService.getStoredBookDetail). Null when
   * nobody tracks it, or for an 18+ title the account can't see.
   */
  async getStoredGameDetail(
    userId: string,
    source: GameSource,
    sourceId: string,
  ): Promise<GameDetailResponseDto | null> {
    const ref = await this.prisma.gameExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { gameItem: true },
    });
    if (!ref) return null;

    const item = ref.gameItem;

    if (item.isAdult && !(await this.ageGate.allowsAdultContent(userId))) {
      return null;
    }

    const hasTimeToBeat =
      item.timeToBeatHastilyMin !== null ||
      item.timeToBeatNormallyMin !== null ||
      item.timeToBeatCompletelyMin !== null;

    return {
      source,
      sourceId,
      title: item.title,
      year: item.releaseDate?.getUTCFullYear() ?? null,
      coverUrl: item.coverUrl,
      isAdult: item.isAdult,
      overview: item.overview,
      backdropUrl: item.backdropUrl,
      screenshots: [],
      genres: item.genres,
      platforms: item.platforms,
      releaseDate: item.releaseDate ? utcDateKey(item.releaseDate) : null,
      releaseDatePrecision: item.releaseDatePrecision,
      upcoming: isItemUpcoming(item),
      website: null,
      stores: [],
      languages: [],
      similarGames: [],
      developers: [],
      publishers: [],
      developerRefs: [],
      publisherRefs: [],
      gameModes: [],
      playerPerspectives: [],
      addons: [],
      otherVersions: [],
      franchises: [],
      ratings: [],
      storyline: null,
      trailerVideoId: null,
      ageRatingImageUrls: [],
      multiplayerModes: [],
      timeToBeat: hasTimeToBeat
        ? {
            hastilyMin: item.timeToBeatHastilyMin,
            normallyMin: item.timeToBeatNormallyMin,
            completelyMin: item.timeToBeatCompletelyMin,
            submissions: item.timeToBeatSubmissions ?? 0,
          }
        : null,
      commentTargetId: item.id,
      entry: await this.entryFor(userId, item.id),
    };
  }

  private async entryFor(
    userId: string,
    gameItemId: string,
  ): Promise<GameEntryResponseDto | null> {
    const entryRow = await this.prisma.gameEntry.findUnique({
      where: { userId_gameItemId: { userId, gameItemId } },
      include: ENTRY_INCLUDE,
    });
    if (!entryRow) return null;

    return toEntryDto(
      entryRow,
      await this.reviews.getRating(userId, WorkTargetType.GAME, gameItemId),
    );
  }
}
