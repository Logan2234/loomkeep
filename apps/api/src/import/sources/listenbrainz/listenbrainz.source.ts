import { ErrorCode } from "@loomkeep/shared/catalog";
import { Domain, MusicSource, MusicStatus } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import { MusicEntryImportWriter } from "../../../music/music-entry-import.writer";
import { MusicItemService } from "../../../music/music-item.service";
import { ListenBrainzProvider } from "../../../music/providers/listenbrainz.provider";
import {
  MusicBrainzProvider,
  coverUrlFor,
} from "../../../music/providers/musicbrainz.provider";
import { PrismaService } from "../../../prisma/prisma.service";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "../../dto/import-report-response.dto";
import type { ImportReportTileResponseDto } from "../../dto/import-report-tile-response.dto";
import {
  type CommitDecisions,
  type ImportReq,
  type ProgressReporter,
  indexPlanMatches,
  indexPlanStatuses,
  pickStatus,
} from "../../import-source";
import {
  type AlbumListening,
  type CompactListen,
  albumListenings,
  parseListenBrainzExport,
  toCompactListen,
} from "./listenbrainz.parser";

// ListenBrainz asks not to page through a whole history with its API: past
// this many listens, its export carries the rest.
export const API_HISTORY_LIMIT = 10_000;
const API_PAGE_SIZE = 1_000;

// Distinct tracks of one session for the album to count as listened to in
// full: there is no track count to compare with, the local catalog has none.
const FULL_ALBUM_TRACKS = 5;
const FULL_EP_TRACKS = 3;
// Below this, all sessions together, an album was only brushed past (a
// playlist, the radio): it isn't suggested at all.
const PARTIAL_MIN_TRACKS = 3;
// Editions looked up on MusicBrainz (1 request/s) to find their album, the
// most heard first.
const MAX_RELEASE_LOOKUPS = 1_000;

// ListenBrainz usernames are MusicBrainz's: most characters are allowed.
const MAX_USERNAME_LENGTH = 64;
const PROFILE_URL =
  /^(?:https?:\/\/)?(?:www\.)?listenbrainz\.org\/user\/([^/?#]+)\/?(?:[?#].*)?$/i;

type ListenBrainzParsed =
  | { kind: "user"; userName: string; sessions: Map<string, Date[]> }
  | { kind: "export"; listens: CompactListen[]; sessions: Map<string, Date[]> };

/**
 * A ListenBrainz listening history (MUS-50): by username through its API, or
 * its export ZIP for a longer one. Rather than every album ever played, it
 * suggests the ones listened to in full, each full session a dated listen,
 * and lists the ones only started, unchecked.
 */
@Injectable()
export class ListenBrainzImportSource implements ImportReq<ListenBrainzParsed> {
  readonly id = "listenbrainz";
  readonly searchDomain = Domain.MUSIC;
  readonly supportsOverwrite = false;

  private readonly logger = new Logger(ListenBrainzImportSource.name);
  private readonly musicWriter: MusicEntryImportWriter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly listenBrainz: ListenBrainzProvider,
    private readonly musicBrainz: MusicBrainzProvider,
    private readonly musicItems: MusicItemService,
  ) {
    this.musicWriter = new MusicEntryImportWriter(prisma);
  }

  parseInput(input: string): ListenBrainzParsed {
    const value = input.trim();

    // A ZIP starts with PK\x03\x04, "UEsD" once in base64.
    if (value.startsWith("UEsD")) {
      return {
        kind: "export",
        listens: parseListenBrainzExport(Buffer.from(value, "base64")),
        sessions: new Map(),
      };
    }

    return { kind: "user", userName: userNameOf(value), sessions: new Map() };
  }

  async buildPlan(
    userId: string,
    parsed: ListenBrainzParsed,
    progress: ProgressReporter,
  ): Promise<ImportPlanResponseDto> {
    let historyLimit: number | undefined;
    let listens: CompactListen[];
    let pages = 0;

    if (parsed.kind === "export") {
      listens = parsed.listens;
      // Only the sessions are needed from here on.
      parsed.listens = [];
    } else {
      const fetched = await this.fetchListens(parsed.userName, progress);
      listens = fetched.listens;
      pages = fetched.pages;
      if (fetched.truncated) historyLimit = API_HISTORY_LIMIT;
    }

    await this.resolveEditions(listens, progress, pages);
    const listenings = albumListenings(listens).filter(
      (album) => album.tracksHeard >= PARTIAL_MIN_TRACKS,
    );
    const albums = listenings.map((l) => l.album);
    const [types, inLibrary] = await Promise.all([
      this.musicItems.albumTypes(albums),
      this.albumsInLibrary(userId, albums),
    ]);

    const listened: ImportPlanItemResponseDto[] = [];
    const started: ImportPlanItemResponseDto[] = [];
    const lastListen = new Map<string, number>();

    for (const listening of listenings) {
      const known = types.get(listening.album);
      // A single isn't an album one listens to in full (MUS-06).
      if (known?.type === "Single") continue;

      const threshold =
        known?.type === "EP" ? FULL_EP_TRACKS : FULL_ALBUM_TRACKS;
      const full = listening.sessions.filter((s) => s.tracks >= threshold);
      const item = toItem(listening, known?.title ?? null, full.length, {
        alreadyInLibrary: inLibrary.has(listening.album),
        status: full.length > 0 ? MusicStatus.LISTENED : MusicStatus.TO_LISTEN,
      });

      if (full.length > 0) {
        parsed.sessions.set(
          item.key,
          full.map((s) => new Date(s.endedAt * 1000)),
        );
        lastListen.set(item.key, full[full.length - 1].endedAt);
        listened.push(item);
      } else {
        started.push(item);
      }
    }

    // The latest listened first; the most heard of the albums only started.
    listened.sort(
      (a, b) => (lastListen.get(b.key) ?? 0) - (lastListen.get(a.key) ?? 0),
    );
    started.sort((a, b) => tracksHeard(b) - tracksHeard(a));

    const total = listened.length + started.length;
    return {
      groups: [
        ...(listened.length > 0
          ? [{ id: MusicStatus.LISTENED, items: listened }]
          : []),
        ...(started.length > 0
          ? [{ id: MusicStatus.TO_LISTEN, items: started, unchecked: true }]
          : []),
      ],
      counts: { total, matched: total, unresolved: 0, apiErrors: 0 },
      searchDomain: Domain.MUSIC,
      ...(historyLimit !== undefined && { historyLimit }),
    };
  }

  async commit(
    userId: string,
    parsed: ListenBrainzParsed,
    plan: ImportPlanResponseDto,
    decisions: CommitDecisions,
    progress: ProgressReporter,
  ): Promise<ImportReportResponseDto> {
    const matchByKey = indexPlanMatches(plan);
    const proposed = indexPlanStatuses(plan);
    progress.setTotal(decisions.include.size);

    let albums = 0;
    let listens = 0;
    let failed = 0;

    for (const key of decisions.include) {
      const match = decisions.overrides.get(key) ?? matchByKey.get(key);
      progress.tick();
      if (!match) continue;

      try {
        const item = await this.musicItems.upsertFromSource(
          match.source as MusicSource,
          match.sourceId,
        );
        const status = pickStatus(
          MusicStatus,
          MusicStatus.TO_LISTEN,
          proposed.get(key),
        );
        const dates = parsed.sessions.get(key) ?? [];

        if (status === MusicStatus.LISTENED && dates.length > 0) {
          listens += await this.musicWriter.addListens(userId, item.id, dates);
        } else {
          await this.musicWriter.addAlbum(userId, item.id, {
            status: MusicStatus.TO_LISTEN,
            notes: null,
            startedAt: null,
            finishedAt: null,
          });
        }

        albums++;
      } catch (err) {
        this.logger.warn(
          `ListenBrainz import of ${match.sourceId} failed`,
          err,
        );
        failed++;
      }
    }

    const tiles: ImportReportTileResponseDto[] = [
      { id: "albums", value: albums },
      { id: "listens", value: listens },
    ];
    if (failed > 0) tiles.push({ id: "failed", value: failed });
    return { overwrite: false, tiles };
  }

  /** The most recent listens, {@link API_HISTORY_LIMIT} at most. */
  private async fetchListens(
    userName: string,
    progress: ProgressReporter,
  ): Promise<{ listens: CompactListen[]; pages: number; truncated: boolean }> {
    const count = await this.listenBrainz.listenCount(userName);

    if (count === null) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportListenBrainzUserNotFound,
        undefined,
        "ListenBrainz user not found",
      );
    }

    const wanted = Math.min(count, API_HISTORY_LIMIT);
    progress.setTotal(Math.ceil(wanted / API_PAGE_SIZE));
    const listens: CompactListen[] = [];
    let maxTs: number | null = null;
    let read = 0;
    let pages = 0;

    while (read < wanted) {
      const page = await this.listenBrainz.listensBefore(
        userName,
        maxTs,
        Math.min(API_PAGE_SIZE, wanted - read),
      );
      progress.tick();
      pages++;
      if (page.length === 0) break;

      read += page.length;

      for (const raw of page) {
        const listen = toCompactListen(raw);
        if (listen) listens.push(listen);
      }

      // Newest first: the next page ends before this one's oldest listen.
      maxTs = page[page.length - 1].listened_at;
    }

    return { listens, pages, truncated: count > API_HISTORY_LIMIT };
  }

  /**
   * Gives listens that name only their edition its album, from MusicBrainz:
   * the export carries no release group. Only editions heard enough to be
   * suggested are looked up.
   */
  private async resolveEditions(
    listens: CompactListen[],
    progress: ProgressReporter,
    alreadyDone: number,
  ): Promise<void> {
    const tracksByRelease = new Map<string, Set<string>>();

    for (const listen of listens) {
      if (listen.album || !listen.release) continue;
      const tracks = tracksByRelease.get(listen.release) ?? new Set();
      tracks.add(listen.track);
      tracksByRelease.set(listen.release, tracks);
    }

    const releases = [...tracksByRelease.entries()]
      .filter(([, tracks]) => tracks.size >= PARTIAL_MIN_TRACKS)
      .sort(([, a], [, b]) => b.size - a.size)
      .slice(0, MAX_RELEASE_LOOKUPS)
      .map(([release]) => release);
    if (releases.length === 0) return;

    progress.setTotal(alreadyDone + releases.length);
    const albumOf = new Map<string, string>();

    for (const release of releases) {
      try {
        const album = await this.musicBrainz.releaseGroupIdForRelease(release);
        if (album) albumOf.set(release, album);
      } catch (err) {
        // An edition MusicBrainz no longer knows, or an outage: its listens
        // are left out, the rest of the history still goes through.
        this.logger.warn(`MusicBrainz release ${release} unresolved`, err);
      }

      progress.tick();
    }

    for (const listen of listens) {
      if (!listen.album && listen.release) {
        listen.album = albumOf.get(listen.release) ?? null;
      }
    }
  }

  /** MusicBrainz ids (of the given set) the user already has an entry for. */
  private async albumsInLibrary(
    userId: string,
    albums: string[],
  ): Promise<Set<string>> {
    if (albums.length === 0) return new Set();

    const refs = await this.prisma.musicExternalId.findMany({
      where: { source: MusicSource.MUSICBRAINZ, externalId: { in: albums } },
      select: { externalId: true, musicItemId: true },
    });
    const entries = await this.prisma.musicEntry.findMany({
      where: { userId, musicItemId: { in: refs.map((r) => r.musicItemId) } },
      select: { musicItemId: true },
    });
    const owned = new Set(entries.map((e) => e.musicItemId));
    return new Set(
      refs.filter((r) => owned.has(r.musicItemId)).map((r) => r.externalId),
    );
  }
}

/**
 * The user a value names: a username, or the address of its ListenBrainz
 * page. Whether it exists, only ListenBrainz says.
 */
function userNameOf(value: string): string {
  const fromUrl = value.match(PROFILE_URL)?.[1];
  let userName = value;

  if (fromUrl) {
    try {
      userName = decodeURIComponent(fromUrl);
    } catch {
      userName = "";
    }
  }

  if (userName === "" || userName.length > MAX_USERNAME_LENGTH) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportListenBrainzUserNotFound,
    );
  }

  return userName;
}

function toItem(
  listening: AlbumListening,
  catalogTitle: string | null,
  listens: number,
  options: { alreadyInLibrary: boolean; status: MusicStatus },
): ImportPlanItemResponseDto {
  const sourceTitle = listening.title ?? catalogTitle ?? listening.album;
  const title = catalogTitle ?? sourceTitle;
  const coverUrl = coverUrlFor(listening.album);

  return {
    key: listening.album,
    title,
    sourceTitle,
    context: {
      kind: "album",
      artist: listening.artist,
      listens,
      tracksHeard: listening.tracksHeard,
    },
    coverUrl,
    match: {
      source: MusicSource.MUSICBRAINZ,
      sourceId: listening.album,
      title,
      year: null,
      coverUrl,
    },
    include: options.status === MusicStatus.LISTENED,
    alreadyInLibrary: options.alreadyInLibrary,
    defaultStatus: options.status,
  };
}

function tracksHeard(item: ImportPlanItemResponseDto): number {
  return item.context.kind === "album" ? item.context.tracksHeard : 0;
}
