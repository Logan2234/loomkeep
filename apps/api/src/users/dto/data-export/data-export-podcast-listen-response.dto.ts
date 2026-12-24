import type { DataExportPodcastListen } from "../../../podcasts/podcast-export.types";

export class DataExportPodcastListenPodcastResponseDto {
  /**
   * The podcast's title.
   * @example "Radiolab"
   */
  title!: string;

  /**
   * Its id in its catalogue.
   * @example "9b024349-ccf0-5f69-a609-6b82873eab3c"
   */
  sourceId!: string;
}

export class DataExportPodcastListenResponseDto implements DataExportPodcastListen {
  /** The podcast. */
  podcast!: DataExportPodcastListenPodcastResponseDto;

  /**
   * The id the podcast's feed gives the episode.
   * @example "radiolab-2026-12-18"
   */
  episodeGuid!: string;

  /**
   * The episode's title.
   * @example "The Wood Wide Web"
   */
  episodeTitle!: string;

  /**
   * When the episode came out.
   * @example "2026-12-18T15:00:00.000Z"
   */
  episodePublishedAt!: string;

  /**
   * When it was listened to; null when unknown.
   * @example "2026-12-20T08:10:00.000Z"
   */
  listenedAt!: string | null;
}
