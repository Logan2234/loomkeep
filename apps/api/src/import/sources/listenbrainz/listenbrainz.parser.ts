import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import type { ListenBrainzListen } from "../../../music/providers/listenbrainz.provider";
import { forEachZipEntryByPath } from "../../zip";

/** What the import keeps of a listen. */
export interface CompactListen {
  /** Epoch seconds. */
  at: number;
  /** The MusicBrainz release group, when the listen names it. */
  album: string | null;
  /** The edition, the way to the release group when only it is known. */
  release: string | null;
  /** The recording, else the track's name: what tells two tracks apart. */
  track: string;
  title: string | null;
  artist: string | null;
}

/** An album's listens, cut into sessions. */
export interface AlbumListening {
  album: string;
  title: string | null;
  artist: string | null;
  /** Distinct tracks heard, all sessions together. */
  tracksHeard: number;
  /** Each session's end and how many distinct tracks it went through. */
  sessions: { endedAt: number; tracks: number }[];
}

/** More than this between two tracks of an album, and a new session starts. */
export const SESSION_GAP_SECONDS = 30 * 60;

// The export names each month `listens/<year>/<month>.jsonl`.
const LISTENS_FILE = /(^|\/)listens\/\d{4}\/\d{1,2}\.jsonl$/;

export function toCompactListen(
  listen: ListenBrainzListen,
): CompactListen | null {
  const meta = listen.track_metadata;
  const mapping = meta?.mbid_mapping ?? null;
  const info = meta?.additional_info;
  const album = mapping?.release_group_mbid ?? info?.release_group_mbid ?? null;
  const release = mapping?.release_mbid ?? info?.release_mbid ?? null;
  const track =
    mapping?.recording_mbid ??
    info?.recording_mbid ??
    meta?.track_name?.trim().toLowerCase() ??
    null;

  // Nothing ties it to an album, or to a track of one: it can't count.
  if ((!album && !release) || !track || !Number.isFinite(listen.listened_at)) {
    return null;
  }

  return {
    at: listen.listened_at,
    album,
    release,
    track,
    title: meta?.release_name ?? null,
    artist: meta?.artist_name ?? null,
  };
}

/**
 * The listens of a ListenBrainz export ZIP, read one month at a time so only
 * what the import keeps stays in memory.
 */
export function parseListenBrainzExport(zip: Buffer): CompactListen[] {
  if (zip.length === 0) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveEmpty,
    );
  }

  const listens: CompactListen[] = [];
  let months = 0;

  try {
    forEachZipEntryByPath(
      zip,
      (path) => LISTENS_FILE.test(path),
      (_path, text) => {
        months++;

        for (const line of text.split("\n")) {
          if (line.trim() === "") continue;
          const listen = toCompactListen(
            JSON.parse(line) as ListenBrainzListen,
          );
          if (listen) listens.push(listen);
        }
      },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportArchiveMalformed,
        undefined,
        "Could not read the archive — a listens file is malformed",
      );
    }

    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveUnreadable,
      undefined,
      error instanceof Error ? error.message : "Could not read the archive",
    );
  }

  if (months === 0) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.ImportArchiveMissingFiles,
      undefined,
      "Missing required file(s) in the archive: listens/<year>/<month>.jsonl",
    );
  }

  return listens;
}

/**
 * Each album's listens, cut into sessions: a session ends when more than
 * {@link SESSION_GAP_SECONDS} pass between two of its tracks. Listens that
 * name no release group are left out: the caller resolves their edition first.
 */
export function albumListenings(listens: CompactListen[]): AlbumListening[] {
  const byAlbum = new Map<string, CompactListen[]>();

  for (const listen of listens) {
    if (!listen.album) continue;
    const group = byAlbum.get(listen.album) ?? [];
    group.push(listen);
    byAlbum.set(listen.album, group);
  }

  return [...byAlbum.entries()].map(([album, group]) => {
    group.sort((a, b) => a.at - b.at);
    const sessions: AlbumListening["sessions"] = [];
    let tracks = new Set<string>();
    let endedAt = group[0].at;

    for (const listen of group) {
      if (listen.at - endedAt > SESSION_GAP_SECONDS) {
        sessions.push({ endedAt, tracks: tracks.size });
        tracks = new Set();
      }

      tracks.add(listen.track);
      endedAt = listen.at;
    }

    sessions.push({ endedAt, tracks: tracks.size });

    // The latest listen names the album as the user last saw it.
    const latest = group[group.length - 1];
    return {
      album,
      title: latest.title,
      artist: latest.artist,
      tracksHeard: new Set(group.map((l) => l.track)).size,
      sessions,
    };
  });
}
