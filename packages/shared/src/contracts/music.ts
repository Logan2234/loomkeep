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
  "status",
] as const;
export type MusicSortKey = (typeof MUSIC_SORT_KEYS)[number];
