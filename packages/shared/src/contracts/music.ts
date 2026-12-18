/** Streaming services first, then stores: the album page's display order. */
export const LISTEN_SERVICES = [
  "SPOTIFY",
  "APPLE_MUSIC",
  "DEEZER",
  "YOUTUBE_MUSIC",
  "TIDAL",
  "QOBUZ",
  "BANDCAMP",
  "AMAZON_MUSIC",
] as const;
export type ListenService = (typeof LISTEN_SERVICES)[number];

export const MUSIC_SORT_KEYS = [
  "added",
  "title",
  "artist",
  "rating",
  "finished",
  "started",
  "released",
  "status",
] as const;
export type MusicSortKey = (typeof MUSIC_SORT_KEYS)[number];

/** MusicBrainz's primary release types, as `MusicItem.albumType` stores them. */
export const MUSIC_ALBUM_TYPES = [
  "Album",
  "EP",
  "Single",
  "Broadcast",
  "Other",
] as const;
export type MusicAlbumType = (typeof MUSIC_ALBUM_TYPES)[number];

/** A track's credited roles (MUS-41), in the order the album page lists them. */
export const TRACK_CREDIT_ROLES = [
  "PRODUCER",
  "CO_PRODUCER",
  "ARRANGER",
  "REMIXER",
  "VOCALS",
  "INSTRUMENT",
  "PERFORMER",
  "PROGRAMMING",
  "CONDUCTOR",
  "RECORDING",
  "MIX",
  "ENGINEER",
  "MASTERING",
] as const;
export type TrackCreditRole = (typeof TRACK_CREDIT_ROLES)[number];
