import {
  CreatorSource,
  LISTEN_SERVICES,
  type ListenService,
  TRACK_CREDIT_ROLES,
  type TrackCreditRole,
} from "@loomkeep/shared/contracts";
import { MusicSource } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { HTTP_TIMEOUT_MS } from "../../common/http.util";
import {
  type ProviderHttpClient,
  ProviderHttpService,
} from "../../quota/provider-http.service";
import type { ListenLinkResponseDto } from "../dto/music-detail-response.dto";
import type { MusicSummaryResponseDto } from "../dto/music-summary-response.dto";
import type {
  TrackCreditResponseDto,
  TrackCreditsResponseDto,
} from "../dto/music-track-credits-response.dto";
import type { MusicTrackResponseDto } from "../dto/music-track-response.dto";
import type {
  MusicArtistMatch,
  MusicCatalogProvider,
  MusicUrlRelation,
  ProviderMusicArtist,
  ProviderMusicCore,
  ProviderMusicDetails,
} from "./music-provider.types";

export const MUSICBRAINZ_API_URL = "https://musicbrainz.org/ws/2";
export const COVER_ART_URL = "https://coverartarchive.org";

// MusicBrainz's usage policy caps unauthenticated requests at ~1/second per
// IP. Since this app calls out from a single self-hosted origin, this
// throttle is shared across every user of the instance — not per-user.
const MIN_REQUEST_INTERVAL_MS = 1050;

// One browse page: an artist page without the local catalog shows their 100
// first release groups, MusicBrainz's largest page.
const ARTIST_RELEASE_GROUPS_PAGE = 100;
// An artist's albums, without the local catalog: up to three throttled
// pages, enough for nearly every discography.
const MAX_ALBUM_PAGES = 3;

interface MusicBrainzArtistCredit {
  name: string;
  artist?: { id: string; name: string; "sort-name"?: string };
}

interface MusicBrainzRelation {
  type: string;
  "target-type"?: string;
  attributes?: string[];
  url?: { resource: string };
  artist?: { id: string; name: string };
}

interface MusicBrainzReleaseGroup {
  id: string;
  title: string;
  "primary-type"?: string;
  "secondary-types"?: string[];
  "first-release-date"?: string;
  "artist-credit"?: MusicBrainzArtistCredit[];
  disambiguation?: string;
  relations?: MusicBrainzRelation[];
}

interface MusicBrainzArtist {
  id: string;
  name: string;
  type?: string | null;
  "life-span"?: { begin?: string | null; end?: string | null };
  relations?: MusicBrainzRelation[];
}

interface MusicBrainzArtistSearch {
  artists?: (MusicBrainzArtist & { score?: number })[];
}

interface MusicBrainzReleaseGroupSearch {
  "release-group-count"?: number;
  "release-groups"?: MusicBrainzReleaseGroup[];
}

interface MusicBrainzTrack {
  position: number;
  title: string;
  /** Duration in milliseconds, when known. */
  length?: number;
  recording?: { id: string; relations?: MusicBrainzRelation[] };
}

interface MusicBrainzMedium {
  format?: string | null;
  tracks?: MusicBrainzTrack[];
}

interface MusicBrainzLabelInfo {
  label?: { name: string };
  "catalog-number"?: string;
}

interface MusicBrainzRelease {
  id: string;
  status?: string;
  relations?: MusicBrainzRelation[];
  "release-group"?: { id: string };
  "label-info"?: MusicBrainzLabelInfo[];
  media?: MusicBrainzMedium[];
}

interface MusicBrainzReleaseSearch {
  releases?: MusicBrainzRelease[];
}

// A curated subset of MusicBrainz's many url-relationship types, in display order.
const EXTERNAL_LINK_LABELS: Record<string, string> = {
  "official homepage": "Site officiel",
  discogs: "Discogs",
  wikidata: "Wikidata",
  wikipedia: "Wikipedia",
};

/**
 * Albums, from the MusicBrainz API (+ Cover Art Archive for covers) — the
 * sole music source. Free, keyless, but rate-limited (see
 * `MIN_REQUEST_INTERVAL_MS`) and requires an identifying `User-Agent`.
 */
@Injectable()
export class MusicBrainzProvider implements MusicCatalogProvider {
  private readonly logger = new Logger(MusicBrainzProvider.name);
  readonly source = MusicSource.MUSICBRAINZ;

  private readonly client: ProviderHttpClient;

  constructor(http: ProviderHttpService) {
    this.client = http.client({
      provider: "musicbrainz",
      sourceLabel: "MusicBrainz",
      identify: true,
      minIntervalMs: MIN_REQUEST_INTERVAL_MS,
    });
  }

  async search(query: string): Promise<MusicSummaryResponseDto[]> {
    const params = new URLSearchParams({ query, fmt: "json", limit: "20" });
    const data = await this.get<MusicBrainzReleaseGroupSearch>(
      `/release-group/?${params}`,
    );
    return recordsFirst(
      (data["release-groups"] ?? []).map((rg) => this.toSummary(rg)),
    );
  }

  async getDetails(sourceId: string): Promise<ProviderMusicDetails> {
    const params = new URLSearchParams({
      // No genres nor tags: they are non-commercial data (MUS-15).
      inc: "artist-credits+url-rels",
      fmt: "json",
    });
    const releaseGroup = await this.get<MusicBrainzReleaseGroup>(
      `/release-group/${encodeURIComponent(sourceId)}?${params}`,
      "Album not found on MusicBrainz",
    );
    const urlRelations = (releaseGroup.relations ?? []).flatMap(toUrlRelation);
    const date = releaseGroup["first-release-date"];

    return this.withEditions({
      summary: this.toSummary(releaseGroup),
      genres: null,
      albumType: releaseGroup["primary-type"] ?? null,
      releaseDate: toIsoDate(date),
      releaseDatePrecision: datePrecision(date),
      primaryArtistId: releaseGroup["artist-credit"]?.[0]?.artist?.id ?? null,
      artistCredits: (releaseGroup["artist-credit"] ?? []).flatMap(
        ({ artist }) =>
          artist
            ? [
                {
                  id: artist.id,
                  name: artist.name,
                  sortName: artist["sort-name"] ?? artist.name,
                },
              ]
            : [],
      ),
      wikidataId: wikidataIdFrom(urlRelations),
      externalIds: [
        { source: MusicSource.MUSICBRAINZ, externalId: releaseGroup.id },
      ],
      disambiguation: releaseGroup.disambiguation || null,
      externalLinks: externalLinksFrom(urlRelations),
      urlRelations,
    });
  }

  /**
   * Completes an album with what lives on its editions, from the API: one
   * throttled call, whether the album itself came from the API or from the
   * local catalog.
   */
  async withEditions(core: ProviderMusicCore): Promise<ProviderMusicDetails> {
    const { urlRelations, ...album } = core;
    // Track listing, label and catalog number live on a release (a specific
    // edition), not the release-group — a deluxe edition/reissue can differ.
    const fetchedReleases = await this.releases(core.summary.sourceId);
    const releases = fetchedReleases ?? [];
    const release =
      releases.find((r) => r.status === "Official") ?? releases[0] ?? null;
    const tracks = trackListFrom(release);
    const knownDurations = tracks
      .map((t) => t.durationMs)
      .filter((d): d is number => d !== null);
    const labelInfo = release?.["label-info"]?.[0];

    return {
      ...album,
      trackCount: tracks.length > 0 ? tracks.length : null,
      listenLinks: listenLinksFrom([
        ...urlRelations,
        ...releases.flatMap((r) => (r.relations ?? []).flatMap(toUrlRelation)),
      ]),
      label: labelInfo?.label?.name ?? null,
      catalogNumber: labelInfo?.["catalog-number"] ?? null,
      tracks,
      releaseId: release?.id ?? null,
      totalDurationMs:
        knownDurations.length > 0
          ? knownDurations.reduce((a, b) => a + b, 0)
          : null,
      ...(fetchedReleases === null ? { partial: true } : {}),
    };
  }

  /**
   * The release-group's editions, for label/catalog/tracklist data the
   * release-group itself doesn't carry (the "Official" one represents it),
   * and for streaming and store links, which MusicBrainz files per edition.
   */
  private async releases(
    releaseGroupId: string,
  ): Promise<MusicBrainzRelease[] | null> {
    const params = new URLSearchParams({
      "release-group": releaseGroupId,
      inc: "labels+recordings+media+url-rels",
      fmt: "json",
      limit: "25",
    });

    try {
      const data = await this.get<MusicBrainzReleaseSearch>(
        `/release?${params}`,
      );
      return data.releases ?? [];
    } catch (err) {
      this.logger.warn(
        `MusicBrainz editions of ${releaseGroupId} unavailable: ${(err as Error).message}`,
      );
      return null;
    }
  }

  /**
   * Who plays, sings and produced each track of one edition (MUS-41): one
   * throttled call, the recordings' relationships being on no other request.
   */
  async trackCredits(releaseId: string): Promise<TrackCreditsResponseDto[]> {
    const release = await this.get<MusicBrainzRelease>(
      `/release/${encodeURIComponent(releaseId)}?${new URLSearchParams({
        inc: "recordings+recording-level-rels+artist-rels",
        fmt: "json",
      })}`,
    );
    return (release.media ?? [])
      .flatMap((medium) => medium.tracks ?? [])
      .flatMap(({ recording }) => {
        const credits = trackCreditsFrom(recording?.relations ?? []);
        return recording && credits.length > 0
          ? [{ recordingId: recording.id, credits }]
          : [];
      });
  }

  /**
   * An artist and their release groups, for an instance without the local
   * catalog: two throttled calls.
   */
  async getArtist(artistId: string): Promise<ProviderMusicArtist> {
    const artist = await this.get<MusicBrainzArtist>(
      `/artist/${encodeURIComponent(artistId)}?${new URLSearchParams({ inc: "url-rels", fmt: "json" })}`,
      "Artist not found on MusicBrainz",
    );
    const browse = await this.get<MusicBrainzReleaseGroupSearch>(
      `/release-group?${new URLSearchParams({
        artist: artistId,
        inc: "artist-credits",
        fmt: "json",
        limit: String(ARTIST_RELEASE_GROUPS_PAGE),
        // Leaves out bootlegs, as the MusicBrainz website does.
        "release-group-status": "website-default",
      })}`,
    );

    return {
      id: artist.id,
      name: artist.name,
      type: artist.type ?? null,
      begin: artist["life-span"]?.begin ?? null,
      end: artist["life-span"]?.end ?? null,
      wikidataId: wikidataIdFrom(
        (artist.relations ?? []).flatMap(toUrlRelation),
      ),
      releaseGroups: (browse["release-groups"] ?? []).map((rg) => ({
        summary: this.toSummary(rg),
        secondaryTypes: rg["secondary-types"] ?? [],
        firstReleaseDate: rg["first-release-date"] || null,
        releaseCount: null,
      })),
    };
  }

  /** Artists whose name matches, for an instance without the local catalog. */
  async searchArtists(query: string): Promise<MusicArtistMatch[]> {
    const data = await this.get<MusicBrainzArtistSearch>(
      `/artist?${new URLSearchParams({ query, fmt: "json", limit: "10" })}`,
    );
    return (data.artists ?? []).map((artist) => ({
      id: artist.id,
      name: artist.name,
      releaseGroupCount: null,
      score: artist.score ?? null,
      topReleaseGroup: null,
    }));
  }

  /**
   * The album a disc's barcode belongs to (MUS-70), and the format of its
   * physical edition: a barcode often covers a digital edition too, which
   * says nothing of the disc in hand.
   */
  async findByBarcode(
    barcode: string,
  ): Promise<{ releaseGroupId: string; format: string | null } | null> {
    const data = await this.get<MusicBrainzReleaseSearch>(
      `/release?${new URLSearchParams({
        query: `barcode:${barcode}`,
        fmt: "json",
        limit: "10",
      })}`,
    );
    const releases = (data.releases ?? []).filter((r) => r["release-group"]);
    const release =
      releases.find((r) => ownershipFormatOf(r) !== null) ??
      releases.find((r) => !isDigitalOnly(r)) ??
      releases[0];
    if (!release) return null;

    return {
      releaseGroupId: release["release-group"]!.id,
      format: ownershipFormatOf(release),
    };
  }

  /**
   * An artist's studio albums (no secondary type), oldest first, for an
   * instance without the local catalog: their albums paged through, not the
   * artist page's first 100 release groups of every kind.
   */
  async studioAlbums(artistId: string): Promise<MusicSummaryResponseDto[]> {
    const groups: MusicBrainzReleaseGroup[] = [];

    for (let page = 0; page < MAX_ALBUM_PAGES; page++) {
      const request = this.get<MusicBrainzReleaseGroupSearch>(
        `/release-group?${new URLSearchParams({
          artist: artistId,
          type: "album",
          inc: "artist-credits",
          fmt: "json",
          limit: String(ARTIST_RELEASE_GROUPS_PAGE),
          offset: String(page * ARTIST_RELEASE_GROUPS_PAGE),
          "release-group-status": "website-default",
        })}`,
      );
      // A later page failing leaves the albums already read, not none.
      const data = page === 0 ? await request : await request.catch(() => null);
      if (!data) break;

      const found = data["release-groups"] ?? [];
      groups.push(...found);
      const total = data["release-group-count"] ?? Infinity;
      if (found.length < ARTIST_RELEASE_GROUPS_PAGE || groups.length >= total)
        break;
    }

    return groups
      .filter((rg) => (rg["secondary-types"] ?? []).length === 0)
      .sort((a, b) => {
        const [x, y] = [a["first-release-date"], b["first-release-date"]];
        if (!x || !y) return Number(!x) - Number(!y);
        return x.localeCompare(y);
      })
      .map((rg) => this.toSummary(rg));
  }

  /** The release group a release belongs to — album pages are keyed by it. */
  async releaseGroupIdForRelease(releaseId: string): Promise<string | null> {
    const params = new URLSearchParams({ inc: "release-groups", fmt: "json" });
    const release = await this.get<MusicBrainzRelease>(
      `/release/${encodeURIComponent(releaseId)}?${params}`,
    );
    return release["release-group"]?.id ?? null;
  }

  /**
   * Cover art beyond the main front cover (back, booklet…), from the Cover
   * Art Archive. Most albums have no archived extras, and some have none at
   * all (404); null when the archive failed to answer.
   */
  async extraCoverImages(
    releaseGroupId: string,
  ): Promise<{ url: string; type: string }[] | null> {
    const response = await fetch(
      `${COVER_ART_URL}/release-group/${releaseGroupId}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      },
    ).catch(() => null);
    if (response?.status === 404) return [];
    if (!response?.ok) return null;

    const data = (await response.json().catch(() => null)) as {
      images?: { image: string; types?: string[] }[];
    } | null;
    if (!data) return null;

    return (data?.images ?? [])
      .filter((img) => !(img.types ?? []).includes("Front"))
      .map((img) => ({ url: img.image, type: img.types?.[0] ?? "Other" }));
  }

  private toSummary(
    releaseGroup: MusicBrainzReleaseGroup,
  ): MusicSummaryResponseDto {
    return {
      source: MusicSource.MUSICBRAINZ,
      sourceId: releaseGroup.id,
      title: releaseGroup.title,
      artists: (releaseGroup["artist-credit"] ?? []).map(
        (c) => c.artist?.name ?? c.name,
      ),
      year: parseYear(releaseGroup["first-release-date"]),
      coverUrl: coverUrlFor(releaseGroup.id),
      albumType: releaseGroup["primary-type"] ?? null,
    };
  }

  /**
   * GET a MusicBrainz path, throttled to respect the ~1 req/s usage policy
   * and identified via a `User-Agent` (required by that same policy). Retries
   * on 503 (MusicBrainz's rate-limit response) with backoff.
   */
  private async get<T>(path: string, notFoundMessage?: string): Promise<T> {
    return this.client.fetchJson<T>(
      `${MUSICBRAINZ_API_URL}${path}`,
      { headers: { Accept: "application/json" } },
      { notFoundMessage, isRetryable: (status) => status === 503 },
    );
  }
}

/** What a listening journal logs first; singles and the rest follow. */
export function recordsFirst(
  summaries: MusicSummaryResponseDto[],
): MusicSummaryResponseDto[] {
  const isRecord = (s: MusicSummaryResponseDto) =>
    s.albumType === "Album" || s.albumType === "EP";
  return [
    ...summaries.filter(isRecord),
    ...summaries.filter((s) => !isRecord(s)),
  ];
}

// Built directly, not verified — same approach as the other providers' image
// URLs. 404s on albums with no archived cover; the UI must tolerate a broken
// image.
export function coverUrlFor(releaseGroupId: string): string {
  return `${COVER_ART_URL}/release-group/${releaseGroupId}/front-250`;
}

/**
 * The library's code for a release's disc ("VINYL", "CD", "CASSETTE"), from
 * MusicBrainz's many variants of each ("12\" Vinyl", "8cm CD", "SHM-CD"…);
 * null for any other format, digital included.
 */
function ownershipFormatOf(release: MusicBrainzRelease): string | null {
  for (const medium of release.media ?? []) {
    const format = medium.format ?? "";
    if (/vinyl/i.test(format)) return "VINYL";
    if (/cassette/i.test(format)) return "CASSETTE";
    if (/(^|[\s-]|HD)CD(-R)?$/i.test(format)) return "CD";
  }

  return null;
}

/** Every medium digital; a medium of unknown format may well be a disc. */
function isDigitalOnly(release: MusicBrainzRelease): boolean {
  const media = release.media ?? [];
  return (
    media.length > 0 && media.every((m) => /digital/i.test(m.format ?? ""))
  );
}

export function parseYear(date: string | undefined): number | null {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) ? year : null;
}

/** MusicBrainz date strings are "YYYY", "YYYY-MM" or "YYYY-MM-DD" — reports which. */
export function datePrecision(
  date: string | undefined,
): "day" | "month" | "year" | null {
  if (!date) return null;
  if (date.length >= 10) return "day";
  if (date.length >= 7) return "month";
  return "year";
}

/** MusicBrainz dates can be year-only or year-month; both are kept, day/month default to 01. */
export function toIsoDate(date: string | undefined): string | null {
  if (!date) return null;
  const padded = date.length === 4 ? `${date}-01-01` : date;
  const parsed = new Date(padded);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function trackListFrom(
  release: MusicBrainzRelease | null,
): MusicTrackResponseDto[] {
  const tracks = release?.media?.flatMap((m) => m.tracks ?? []) ?? [];
  // Numbered on across discs: MusicBrainz restarts at 1 on each one.
  return tracks.map((t, index) => ({
    position: index + 1,
    title: t.title,
    durationMs: t.length ?? null,
    recordingId: t.recording?.id ?? null,
  }));
}

// MusicBrainz's recording-artist relationship types we show, by role. The
// rest (art direction, booking, "misc"…) are left out.
const CREDIT_ROLES: Record<string, TrackCreditRole> = {
  producer: "PRODUCER",
  arranger: "ARRANGER",
  "instrument arranger": "ARRANGER",
  "vocal arranger": "ARRANGER",
  orchestrator: "ARRANGER",
  remixer: "REMIXER",
  vocal: "VOCALS",
  instrument: "INSTRUMENT",
  performer: "PERFORMER",
  "performing orchestra": "PERFORMER",
  programming: "PROGRAMMING",
  conductor: "CONDUCTOR",
  "chorus master": "CONDUCTOR",
  recording: "RECORDING",
  mix: "MIX",
  engineer: "ENGINEER",
  sound: "ENGINEER",
  audio: "ENGINEER",
  editor: "ENGINEER",
  mastering: "MASTERING",
};

// Attributes that qualify a credit rather than name an instrument or a voice.
const CREDIT_QUALIFIERS = new Set([
  "additional",
  "assistant",
  "associate",
  "cameo",
  "co",
  "executive",
  "guest",
  "minor",
  "solo",
]);

/**
 * One credit per role and instrument (or kind of vocals), its artists merged,
 * in `TRACK_CREDIT_ROLES` order: MusicBrainz files a band's guitar, say, as
 * one relationship per member.
 */
export function trackCreditsFrom(
  relations: MusicBrainzRelation[],
): TrackCreditResponseDto[] {
  const credits = new Map<string, TrackCreditResponseDto>();

  for (const relation of relations) {
    const role = creditRoleOf(relation);
    if (!role || !relation.artist) continue;
    const details = (relation.attributes ?? []).filter(
      (attribute) => !CREDIT_QUALIFIERS.has(attribute),
    );
    // An arranger's or an engineer's attributes name what they worked on, not them.
    const named = role === "INSTRUMENT" || role === "VOCALS";

    for (const detail of named && details.length > 0 ? details : [null]) {
      const key = `${role}:${detail ?? ""}`;
      const credit = credits.get(key) ?? { role, detail, artists: [] };

      if (!credit.artists.some((a) => a.id === relation.artist?.id)) {
        credit.artists.push({
          source: CreatorSource.MUSICBRAINZ,
          id: relation.artist.id,
          name: relation.artist.name,
        });
      }

      credits.set(key, credit);
    }
  }

  return [...credits.values()].sort(
    (a, b) =>
      TRACK_CREDIT_ROLES.indexOf(a.role) - TRACK_CREDIT_ROLES.indexOf(b.role),
  );
}

function creditRoleOf(relation: MusicBrainzRelation): TrackCreditRole | null {
  if (relation["target-type"] !== "artist") return null;
  const role = CREDIT_ROLES[relation.type] ?? null;
  return role === "PRODUCER" && relation.attributes?.includes("co")
    ? "CO_PRODUCER"
    : role;
}

// Matched on the link's host: MusicBrainz files the same service under
// several relationship types ("streaming", "free streaming", "purchase for
// download"…).
const LISTEN_HOSTS: Record<ListenService, RegExp> = {
  SPOTIFY: /^open\.spotify\.com$/,
  APPLE_MUSIC: /^(music|itunes)\.apple\.com$/,
  DEEZER: /(^|\.)deezer\.com$/,
  YOUTUBE_MUSIC: /^music\.youtube\.com$/,
  TIDAL: /^(listen\.)?tidal\.com$/,
  QOBUZ: /(^|\.)qobuz\.com$/,
  BANDCAMP: /(^|\.)bandcamp\.com$/,
  AMAZON_MUSIC: /^(music\.)?amazon\.[a-z.]+$|^www\.amazon\.[a-z.]+$/,
};

function toUrlRelation(relation: MusicBrainzRelation): MusicUrlRelation[] {
  return relation.url?.resource
    ? [{ type: relation.type, url: relation.url.resource }]
    : [];
}

/** One link per listening service, in `LISTEN_SERVICES` order. */
function listenLinksFrom(
  relations: MusicUrlRelation[],
): ListenLinkResponseDto[] {
  const found = new Map<ListenService, string>();

  for (const { url } of relations) {
    let host: string;

    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      continue;
    }

    const service = LISTEN_SERVICES.find((s) => LISTEN_HOSTS[s].test(host));
    if (service && !found.has(service)) found.set(service, url);
  }

  return LISTEN_SERVICES.flatMap((service) =>
    found.has(service) ? [{ service, url: found.get(service)! }] : [],
  );
}

export function wikidataIdFrom(relations: MusicUrlRelation[]): string | null {
  const link = relations.find((r) => r.type === "wikidata");
  return link?.url.match(/\/(Q\d+)$/)?.[1] ?? null;
}

export function externalLinksFrom(
  relations: MusicUrlRelation[],
): { label: string; url: string }[] {
  return relations
    .filter((r) => EXTERNAL_LINK_LABELS[r.type])
    .map((r) => ({ label: EXTERNAL_LINK_LABELS[r.type], url: r.url }));
}
