import { parseWorkPath, type WorkPage } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { storedTypesFor } from "../media/media-item.service";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PrismaService } from "../prisma/prisma.service";
import type { WorkPreviewResponseDto } from "./dto/work-preview-response.dto";

interface CatalogRow {
  title: string;
  overview?: string | null;
  creators?: string[];
  coverUrl: string | null;
  backdropUrl?: string | null;
  releaseDate?: Date | null;
  isAdult?: boolean;
}

/**
 * What a shared link to a work shows, to anyone holding it. Read from the
 * cache only: an anonymous request must never reach a catalogue source and
 * spend its quota. Hence the English base fields, and nothing for a work
 * nobody here references.
 */
@Injectable()
export class WorkPreviewService {
  constructor(private readonly prisma: PrismaService) {}

  /** Null for a path naming no cached work, or an adult one. */
  async find(path: string): Promise<WorkPreviewResponseDto | null> {
    const page = parseWorkPath(path);
    if (!page) return null;

    const row = await this.read(page);
    if (!row || row.isAdult) return null;

    return {
      title: row.title,
      year: row.releaseDate?.getUTCFullYear() ?? null,
      description: row.overview || row.creators?.join(", ") || null,
      imageUrl:
        row.backdropUrl ??
        (page.domain === "PODCASTS"
          ? podcastCoverUrl(row.coverUrl)
          : row.coverUrl),
      wideImage: !!row.backdropUrl,
    };
  }

  private async read(page: WorkPage): Promise<CatalogRow | null> {
    const externalId = page.sourceId;

    switch (page.domain) {
      case "MEDIA": {
        const ref = await this.prisma.mediaExternalId.findFirst({
          where: {
            source: "TMDB",
            externalId,
            type: { in: storedTypesFor(page.type) },
          },
          include: { mediaItem: true },
        });
        return ref?.mediaItem ?? null;
      }

      case "GAMES": {
        const ref = await this.prisma.gameExternalId.findUnique({
          where: { source_externalId: { source: "IGDB", externalId } },
          include: { gameItem: true },
        });
        return ref?.gameItem ?? null;
      }

      case "BOOKS": {
        const ref = await this.prisma.bookExternalId.findUnique({
          where: { source_externalId: { source: "OPEN_LIBRARY", externalId } },
          include: { bookItem: true },
        });
        return ref ? { ...ref.bookItem, creators: ref.bookItem.authors } : null;
      }

      case "MUSIC": {
        const ref = await this.prisma.musicExternalId.findUnique({
          where: { source_externalId: { source: "MUSICBRAINZ", externalId } },
          include: { musicItem: true },
        });
        return ref
          ? { ...ref.musicItem, creators: ref.musicItem.artists }
          : null;
      }

      case "PODCASTS": {
        const ref = await this.prisma.podcastExternalId.findUnique({
          where: {
            source_externalId: { source: "PODCAST_INDEX", externalId },
          },
          include: { podcastItem: true },
        });
        if (!ref) return null;
        const { author } = ref.podcastItem;
        return { ...ref.podcastItem, creators: author ? [author] : [] };
      }
    }
  }
}
