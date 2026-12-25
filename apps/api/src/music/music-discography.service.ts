import { type MusicSource, MusicStatus } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type {
  LibraryArtistResponseDto,
  LibraryArtistsResponseDto,
  MusicDiscographyAlbumResponseDto,
  MusicDiscographyResponseDto,
} from "./dto/music-discography-response.dto";
import type { MusicSummaryResponseDto } from "./dto/music-summary-response.dto";
import { MusicArtistService } from "./music-artist.service";
import { MusicBrowseService } from "./music-browse.service";
import { MusicItemService } from "./music-item.service";
import { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";

const COVERS_SHOWN = 2;
// MusicBrainz's special artist credited on compilations.
const VARIOUS_ARTISTS = "89ad4ac3-39f7-470e-963a-56509c546377";

/**
 * How far the viewer is through their artists' studio albums (MUS-32): the
 * album page's discography card and the library's Artists view.
 */
@Injectable()
export class MusicDiscographyService {
  private readonly logger = new Logger(MusicDiscographyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly items: MusicItemService,
    private readonly musicBrowse: MusicBrowseService,
    private readonly artists: MusicArtistService,
    private readonly localCatalog: LocalMusicBrainzCatalog,
  ) {}

  /** The album's first credited artist's studio albums, with the viewer's statuses. */
  async getDiscography(
    userId: string,
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDiscographyResponseDto> {
    const [artist] = (await this.items.getLiveDetails(source, sourceId))
      .artistRefs;
    if (!artist) return { artist: null, albums: [] };

    const albums = await this.artists.studioAlbums(artist.id);
    const statuses = await this.musicBrowse.statusesBySourceId(
      userId,
      albums.map((album) => album.sourceId),
    );
    return {
      artist,
      albums: albums.map((album) =>
        withStatus(album, statuses.get(album.sourceId)),
      ),
    };
  }

  /**
   * Every artist the viewer's albums credit, latest touched first, with their
   * progress through the studio albums the local catalog knows.
   */
  async getLibraryArtists(userId: string): Promise<LibraryArtistsResponseDto> {
    const entries = await this.prisma.musicEntry.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: {
        status: true,
        updatedAt: true,
        musicItem: {
          select: {
            coverUrl: true,
            externalIds: {
              where: { source: "MUSICBRAINZ" },
              select: { externalId: true },
            },
            credits: {
              orderBy: { position: "asc" },
              select: { artistId: true, name: true, sortName: true },
            },
          },
        },
      },
    });

    const byArtist = new Map<string, LibraryArtistResponseDto>();
    const statuses = new Map<string, MusicStatus>();

    for (const entry of entries) {
      // Latest touched first: an album held twice reads as its latest entry.
      for (const ext of entry.musicItem.externalIds) {
        if (!statuses.has(ext.externalId)) {
          statuses.set(ext.externalId, entry.status as MusicStatus);
        }
      }

      const credited = new Set<string>();

      for (const credit of entry.musicItem.credits) {
        // Once per album, whatever its credit repeats; never "Various
        // Artists", whose catalog would be every compilation's.
        if (
          credited.has(credit.artistId) ||
          credit.artistId === VARIOUS_ARTISTS
        )
          continue;
        credited.add(credit.artistId);

        const artist = byArtist.get(credit.artistId) ?? {
          id: credit.artistId,
          name: credit.name,
          sortName: credit.sortName,
          inLibrary: 0,
          coverUrls: [],
          lastActivityAt: entry.updatedAt.toISOString(),
          studio: null,
        };
        artist.inLibrary += 1;

        if (
          entry.musicItem.coverUrl &&
          artist.coverUrls.length < COVERS_SHOWN &&
          !artist.coverUrls.includes(entry.musicItem.coverUrl)
        ) {
          artist.coverUrls.push(entry.musicItem.coverUrl);
        }

        byArtist.set(credit.artistId, artist);
      }
    }

    const studio = await this.studioAlbumsOf([...byArtist.keys()]);

    for (const artist of byArtist.values()) {
      const albums = studio?.get(artist.id);
      if (!albums) continue;
      const withStatuses = albums.map((album) =>
        withStatus(album, statuses.get(album.sourceId)),
      );
      artist.studio = {
        total: albums.length,
        listened: withStatuses.filter((a) => a.status === MusicStatus.LISTENED)
          .length,
        listening:
          withStatuses.find((a) => a.status === MusicStatus.LISTENING) ?? null,
        // The oldest one still ahead: neither heard, nor under way, nor dropped.
        next:
          withStatuses.find(
            (a) => a.status === null || a.status === MusicStatus.TO_LISTEN,
          ) ?? null,
      };
    }

    return { catalog: studio !== null, artists: [...byArtist.values()] };
  }

  /** Null without the local catalog: the live API would take a call per artist. */
  private async studioAlbumsOf(
    artistIds: string[],
  ): Promise<Map<string, MusicSummaryResponseDto[]> | null> {
    try {
      if (!(await this.localCatalog.isReady())) return null;
      return await this.localCatalog.studioAlbumsOf(artistIds);
    } catch (err) {
      this.logger.warn("Local MusicBrainz studio albums unreadable", err);
      return null;
    }
  }
}

function withStatus(
  album: MusicSummaryResponseDto,
  status: MusicStatus | undefined,
): MusicDiscographyAlbumResponseDto {
  return {
    sourceId: album.sourceId,
    title: album.title,
    year: album.year,
    coverUrl: album.coverUrl,
    status: status ?? null,
  };
}
