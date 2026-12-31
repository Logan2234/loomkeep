import type { PodcastSource, PodcastStatus } from "@loomkeep/shared/enums";
import type { DataExportPodcastEntry } from "../../../podcasts/podcast-export.types";

export class DataExportPodcastExternalIdResponseDto {
  /**
   * The catalogue the id belongs to.
   * @example "PODCAST_INDEX"
   */
  source!: string;

  /**
   * The id there.
   * @example "9b024349-ccf0-5f69-a609-6b82873eab3c"
   */
  externalId!: string;
}

export class DataExportPodcastEntryPodcastResponseDto {
  /**
   * The podcast's title.
   * @example "Radiolab"
   */
  title!: string;

  /**
   * Who makes it.
   * @example "WNYC Studios"
   */
  author!: string | null;

  /**
   * The catalogue Loomkeep reads it from.
   * @example "PODCAST_INDEX"
   */
  canonicalSource!: PodcastSource;

  /**
   * Its id in that catalogue.
   * @example "9b024349-ccf0-5f69-a609-6b82873eab3c"
   */
  sourceId!: string;

  /** Its ids in the catalogue. */
  externalIds!: DataExportPodcastExternalIdResponseDto[];
}

export class DataExportPodcastEntryResponseDto implements DataExportPodcastEntry {
  /** The podcast. */
  podcast!: DataExportPodcastEntryPodcastResponseDto;

  /**
   * Its status.
   * @example "LISTENING"
   */
  status!: PodcastStatus;

  /**
   * The account's rating, 0 to 10 with half points.
   * @example 8.5
   */
  rating!: number | null;

  /**
   * Private notes on the entry.
   * @example "Start with the 2012 episodes"
   */
  notes!: string | null;

  /**
   * Marked as a favourite.
   * @example true
   */
  favorite!: boolean;

  /**
   * Titles of the episodes starred in the show.
   * @example ["The Wubi Effect"]
   */
  favoriteEpisodes!: string[];

  /**
   * When it was started.
   * @example "2026-08-02T20:15:00.000Z"
   */
  startedAt!: string | null;

  /**
   * When it was last taken up again, after being left aside.
   * @example "2026-11-05T08:10:00.000Z"
   */
  resumedAt!: string | null;

  /**
   * When it was finished.
   * @example "2026-08-30T22:40:00.000Z"
   */
  finishedAt!: string | null;

  /**
   * When it was added to the library.
   * @example "2026-03-14T09:26:53.000Z"
   */
  createdAt!: string;
}
