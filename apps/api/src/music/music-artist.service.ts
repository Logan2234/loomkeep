import {
  CreatorCreditKind,
  CreatorGroupKey,
  CreatorSource,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ExpiringCache } from "../common/expiring-cache.util";
import type {
  CreatorGroupResponseDto,
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../creators/dto/person-page-response.dto";
import type { MusicSummaryResponseDto } from "./dto/music-summary-response.dto";
import { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";
import type {
  ArtistReleaseGroup,
  MusicArtistMatch,
  ProviderMusicArtist,
} from "./providers/music-provider.types";
import { MusicBrainzProvider } from "./providers/musicbrainz.provider";
import { WikipediaProvider } from "./providers/wikipedia.provider";

// The discography's tabs, in order: singles last, as they bury the rest of
// many artists' work.
const GROUP_ORDER: CreatorGroupKey[] = [
  CreatorGroupKey.ALBUMS,
  CreatorGroupKey.EPS,
  CreatorGroupKey.LIVE,
  CreatorGroupKey.COMPILATIONS,
  CreatorGroupKey.SINGLES,
];

// Spoken releases aren't part of a discography.
const SPOKEN = new Set(["Interview", "Audiobook", "Audio drama", "Spokenword"]);

const GROUP_ARTIST_TYPES = new Set(["Group", "Orchestra", "Choir"]);

// An album page asks for its artist's studio albums on every visit: kept a
// day, like the album pages themselves (ADR 0002).
const STUDIO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const STUDIO_CACHE_MAX_ENTRIES = 500;

/**
 * An artist's page (MUS-31): the local catalog first, the live API for an
 * artist it doesn't know, and their photo and introduction from Wikidata.
 */
@Injectable()
export class MusicArtistService {
  private readonly logger = new Logger(MusicArtistService.name);
  private readonly studio = new ExpiringCache<MusicSummaryResponseDto[]>(
    STUDIO_CACHE_TTL_MS,
    STUDIO_CACHE_MAX_ENTRIES,
  );

  private readonly studioLoading = new Map<
    string,
    Promise<MusicSummaryResponseDto[]>
  >();

  constructor(
    private readonly localCatalog: LocalMusicBrainzCatalog,
    private readonly musicBrainz: MusicBrainzProvider,
    private readonly wikipedia: WikipediaProvider,
  ) {}

  async getArtistPage(
    artistId: string,
    lang: string,
  ): Promise<PersonPageResponseDto> {
    const artist = await this.artist(artistId);
    const [image, summary] = artist.wikidataId
      ? await Promise.all([
          this.wikipedia.image(artist.wikidataId).catch(() => null),
          this.wikipedia.summary(artist.wikidataId, lang).catch(() => null),
        ])
      : [null, null];
    const groups = discography(artist.releaseGroups);

    return {
      source: CreatorSource.MUSICBRAINZ,
      id: artist.id,
      name: artist.name,
      photoUrl: image?.url ?? null,
      photoCredit: image
        ? {
            author: image.author,
            license: image.license,
            licenseUrl: image.licenseUrl,
            pageUrl: image.pageUrl,
          }
        : null,
      description: summary?.text ?? null,
      descriptionSource: summary
        ? { url: summary.url, lang: summary.lang }
        : null,
      isGroup: GROUP_ARTIST_TYPES.has(artist.type ?? ""),
      birthday: artist.begin,
      deathday: artist.end,
      placeOfBirth: null,
      knownFor: groups[0]?.key ?? null,
      alsoKnownAs: [],
      imdbId: null,
      wikidataId: artist.wikidataId,
      homepage: null,
      groups,
      rareCount: 0,
    };
  }

  /**
   * The artist's studio albums, oldest first: no live, compilation,
   * soundtrack or remix album, as the discography card counts them.
   */
  async studioAlbums(artistId: string): Promise<MusicSummaryResponseDto[]> {
    const cached = this.studio.get(artistId);
    if (cached) return cached;

    // Visits arriving together share one lookup rather than each running it.
    const pending =
      this.studioLoading.get(artistId) ?? this.loadStudioAlbums(artistId);
    this.studioLoading.set(artistId, pending);

    try {
      const albums = await pending;
      this.studio.set(artistId, albums);
      return albums;
    } finally {
      this.studioLoading.delete(artistId);
    }
  }

  /**
   * The catalog's own studio album query, uncapped, rather than the artist
   * page's 500 best known release groups, which can leave albums out.
   */
  private async loadStudioAlbums(
    artistId: string,
  ): Promise<MusicSummaryResponseDto[]> {
    if (await this.localCatalog.isReady()) {
      const local = await this.localCatalog
        .studioAlbumsOf([artistId])
        .catch((err) => {
          this.logger.warn(
            `Local studio albums of ${artistId} unreadable`,
            err,
          );
          return null;
        });
      const albums = local?.get(artistId);
      if (albums) return albums;
    }

    return sortedByDate(
      (await this.musicBrainz.getArtist(artistId)).releaseGroups.filter(
        isStudioAlbum,
      ),
    ).map((group) => group.summary);
  }

  /** For the creator search: the local catalog, else the live API. */
  async searchArtists(query: string): Promise<MusicArtistMatch[]> {
    if (await this.localCatalog.isReady()) {
      const local = await this.localCatalog
        .searchArtists(query)
        .catch((err) => {
          this.logger.warn("Local MusicBrainz artist search failed", err);
          return null;
        });
      if (local) return local;
    }

    return this.musicBrainz.searchArtists(query);
  }

  private async artist(artistId: string): Promise<ProviderMusicArtist> {
    if (await this.localCatalog.isReady()) {
      const local = await this.localCatalog.getArtist(artistId).catch((err) => {
        this.logger.warn(
          `Local MusicBrainz artist ${artistId} unreadable`,
          err,
        );
        return null;
      });
      if (local) return local;
    }

    return this.musicBrainz.getArtist(artistId);
  }
}

function discography(groups: ArtistReleaseGroup[]): CreatorGroupResponseDto[] {
  const byKey = new Map<CreatorGroupKey, CreatorWorkResponseDto[]>();

  for (const group of groups) {
    const key = groupKeyOf(group);
    if (!key) continue;
    byKey.set(key, [...(byKey.get(key) ?? []), toWork(group)]);
  }

  return GROUP_ORDER.flatMap((key) => {
    const works = byKey.get(key);
    return works ? [{ key, works: oldestFirst(works) }] : [];
  });
}

function groupKeyOf(group: ArtistReleaseGroup): CreatorGroupKey | null {
  const secondary = group.secondaryTypes;
  if (secondary.some((type) => SPOKEN.has(type))) return null;
  if (secondary.includes("Live")) return CreatorGroupKey.LIVE;
  if (secondary.includes("Compilation")) return CreatorGroupKey.COMPILATIONS;

  switch (group.summary.albumType) {
    case "Album":
      return CreatorGroupKey.ALBUMS;
    case "EP":
      return CreatorGroupKey.EPS;
    case "Single":
      return CreatorGroupKey.SINGLES;
    default:
      return null;
  }
}

function toWork(group: ArtistReleaseGroup): CreatorWorkResponseDto {
  const date = group.firstReleaseDate;
  return {
    domain: Domain.MUSIC,
    type: null,
    sourceId: group.summary.sourceId,
    title: group.summary.title,
    year: group.summary.year,
    releaseDate: date,
    coverUrl: group.summary.coverUrl,
    isAdult: false,
    jobs: [],
    character: null,
    episodeCount: null,
    genreIds: [],
    upcoming: date !== null && date > new Date().toISOString().slice(0, 10),
    kind: CreatorCreditKind.WORK,
    editionCount: group.releaseCount,
    series: null,
    versionKind: null,
    status: null,
  };
}

/** The API's order for a group: oldest first, undated last. */
function oldestFirst(
  works: CreatorWorkResponseDto[],
): CreatorWorkResponseDto[] {
  return [...works].sort((a, b) => {
    if (!a.releaseDate || !b.releaseDate) {
      return Number(!a.releaseDate) - Number(!b.releaseDate);
    }

    return a.releaseDate.localeCompare(b.releaseDate);
  });
}

function isStudioAlbum(group: ArtistReleaseGroup): boolean {
  return (
    group.summary.albumType === "Album" && group.secondaryTypes.length === 0
  );
}

function sortedByDate(groups: ArtistReleaseGroup[]): ArtistReleaseGroup[] {
  return [...groups].sort((a, b) => {
    if (!a.firstReleaseDate || !b.firstReleaseDate) {
      return Number(!a.firstReleaseDate) - Number(!b.firstReleaseDate);
    }

    return a.firstReleaseDate.localeCompare(b.firstReleaseDate);
  });
}
