import { CreatorSource } from "@loomkeep/shared/contracts";
import { type MusicSource, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { utcDateKey } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import { isItemUpcoming } from "../work/release-date.util";
import type { MusicDetailResponseDto } from "./dto/music-detail-response.dto";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import { ENTRY_INCLUDE, toEntryDto } from "./music-entry.mapper";
import { MusicItemService } from "./music-item.service";

/**
 * The album page: the catalogue's details and the user's entry in one call.
 */
@Injectable()
export class MusicDetailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly musicItemService: MusicItemService,
    private readonly reviews: ReviewService,
  ) {}

  /**
   * Album detail page: catalogue metadata + the user's library state in one
   * call. Served from the cache when the album is already persisted,
   * otherwise fetched live (persisting nothing — a previewed album must not
   * enter the on-demand cache).
   */
  async getMusicDetail(
    userId: string,
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetailResponseDto> {
    const details = await this.musicItemService.getLiveDetails(
      source,
      sourceId,
    );

    const ref = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
    });

    return {
      ...details,
      commentTargetId: ref?.musicItemId ?? null,
      entry: ref ? await this.entryFor(userId, ref.musicItemId) : null,
    };
  }

  /**
   * The page's first paint for an album the instance already stores, without
   * calling MusicBrainz (see BookLibraryService.getStoredBookDetail). The
   * track list and links stay empty until getMusicDetail answers. Null when
   * nobody tracks the album.
   */
  async getStoredMusicDetail(
    userId: string,
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetailResponseDto | null> {
    const ref = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: {
        musicItem: { include: { credits: { orderBy: { position: "asc" } } } },
      },
    });
    if (!ref) return null;

    const item = ref.musicItem;
    return {
      source,
      sourceId,
      title: item.title,
      artists: item.artists,
      artistRefs: item.credits.map((artist) => ({
        source: CreatorSource.MUSICBRAINZ,
        id: artist.artistId,
        name: artist.name,
      })),
      year: item.releaseDate?.getUTCFullYear() ?? null,
      coverUrl: item.coverUrl,
      genres: item.genres,
      albumType: item.albumType,
      trackCount: item.trackCount,
      releaseDate: item.releaseDate ? utcDateKey(item.releaseDate) : null,
      releaseDatePrecision:
        item.releaseDatePrecision === "DAY" ||
        item.releaseDatePrecision === "MONTH" ||
        item.releaseDatePrecision === "YEAR"
          ? (item.releaseDatePrecision.toLowerCase() as
              "day" | "month" | "year")
          : null,
      upcoming: isItemUpcoming(item),
      disambiguation: null,
      externalLinks: [],
      listenLinks: [],
      label: null,
      catalogNumber: null,
      tracks: [],
      totalDurationMs: null,
      commentTargetId: item.id,
      entry: await this.entryFor(userId, item.id),
    };
  }

  private async entryFor(
    userId: string,
    musicItemId: string,
  ): Promise<MusicEntryResponseDto | null> {
    const entryRow = await this.prisma.musicEntry.findUnique({
      where: { userId_musicItemId: { userId, musicItemId } },
      include: ENTRY_INCLUDE,
    });
    if (!entryRow) return null;

    return toEntryDto(
      entryRow,
      await this.reviews.getRating(userId, WorkTargetType.MUSIC, musicItemId),
    );
  }
}
