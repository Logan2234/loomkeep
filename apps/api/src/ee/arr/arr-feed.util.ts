import type { ExternalSource, MediaType } from "@prisma/client";
import { VARIOUS_ARTISTS } from "../../music/various-artists.util";

export interface ArrFeedItem {
  title: string;
  type: MediaType;
  externalIds: { source: ExternalSource; externalId: string }[];
}

/** Radarr's "StevenLu Custom" import list: a JSON array read by `imdb_id`. */
export interface RadarrListItem {
  title: string;
  imdb_id: string;
}

/** Sonarr's "Custom List" import list: a JSON array read by `tvdbId`. */
export interface SonarrListItem {
  title: string;
  tvdbId: number;
}

/** An album's credited artist, by MusicBrainz id. */
export interface ArrFeedArtist {
  artistId: string;
  name: string;
}

/**
 * Lidarr's "Custom List" import list: a JSON array read by `MusicBrainzId`,
 * an artist id. Lidarr follows artists, not albums.
 */
export interface LidarrListItem {
  MusicBrainzId: string;
  artistName: string;
}

const idOf = (item: ArrFeedItem, source: ExternalSource) =>
  item.externalIds.find((id) => id.source === source)?.externalId;

// A title without the id the tool looks up by is left out rather than sent
// by name: a search on a title alone can queue the wrong film or series.

export function radarrList(items: ArrFeedItem[]): RadarrListItem[] {
  return items.flatMap((item) => {
    const imdbId = idOf(item, "IMDB");
    return item.type === "MOVIE" && imdbId
      ? [{ title: item.title, imdb_id: imdbId }]
      : [];
  });
}

export function sonarrList(items: ArrFeedItem[]): SonarrListItem[] {
  return items.flatMap((item) => {
    const tvdbId = Number(idOf(item, "TVDB"));
    return item.type !== "MOVIE" && Number.isInteger(tvdbId) && tvdbId > 0
      ? [{ title: item.title, tvdbId }]
      : [];
  });
}

export function lidarrList(artists: ArrFeedArtist[]): LidarrListItem[] {
  // Following it would queue tens of thousands of unrelated albums.
  const seen = new Set<string>([VARIOUS_ARTISTS]);
  return artists.flatMap(({ artistId, name }) => {
    if (seen.has(artistId)) return [];
    seen.add(artistId);
    return [{ MusicBrainzId: artistId, artistName: name }];
  });
}
