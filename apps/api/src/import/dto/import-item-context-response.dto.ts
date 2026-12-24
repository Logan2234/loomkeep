import { EntryStatus } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

// An import item's context is a discriminated union — each branch gets its
// own class and the containing DTO composes them with @ApiExtraModels +
// oneOf, same technique as auth/dto/login-response.dto.ts.

/** Locale-independent preview data. The client formats numbers and messages. */
class BookImportContextResponseDto {
  @ApiProperty({ enum: ["book"] })
  kind!: "book";

  rating!: number | null;
}

class GameImportContextResponseDto {
  @ApiProperty({ enum: ["game"] })
  kind!: "game";

  playtimeMinutes!: number;
  recentlyPlayed!: boolean;
  unknownTitle?: boolean;
}

class SeriesImportContextResponseDto {
  @ApiProperty({ enum: ["series"] })
  kind!: "series";

  episodesWatched!: number;

  /**
   * The status the source states outright, when it says nothing about
   * episodes (a rated IMDb series is being watched). Null otherwise.
   */
  @ApiProperty({
    enum: Object.values(EntryStatus),
    nullable: true,
    required: false,
  })
  status?: EntryStatus | null;

  rating!: number | null;
  favorite!: boolean;

  /** Seasons the source rates on their own. */
  ratedSeasons!: number;

  /** Episodes the source rates on their own, watched or not. */
  ratedEpisodes!: number;
}

class MovieImportContextResponseDto {
  @ApiProperty({ enum: ["movie"] })
  kind!: "movie";

  year!: number | null;
  rewatches!: number;
  rating!: number | null;
  favorite!: boolean;

  /** The status the source states outright (a film dropped midway). Null otherwise. */
  @ApiProperty({
    enum: Object.values(EntryStatus),
    nullable: true,
    required: false,
  })
  status?: EntryStatus | null;
}

/** A row of Loomkeep's own CSV: what the file states, nothing more. */
class CsvRowImportContextResponseDto {
  @ApiProperty({ enum: ["row"] })
  kind!: "row";

  year!: number | null;

  @ApiProperty({ enum: ["planned", "in_progress", "completed", "dropped"] })
  status!: "planned" | "in_progress" | "completed" | "dropped";

  rating!: number | null;
}

/** An album from a listening history (ListenBrainz). */
class AlbumImportContextResponseDto {
  @ApiProperty({ enum: ["album"] })
  kind!: "album";

  artist!: string | null;

  /** Sessions that went through the album: its dated listens. */
  listens!: number;

  /** Distinct tracks heard, all sessions together. */
  tracksHeard!: number;
}

/** A podcast subscription (OPML): the file names the show, no more. */
class PodcastImportContextResponseDto {
  @ApiProperty({ enum: ["podcast"] })
  kind!: "podcast";

  /** Who makes it, from the catalogue; null while unmatched. */
  author!: string | null;
}

export const IMPORT_ITEM_CONTEXT_MODELS = [
  BookImportContextResponseDto,
  GameImportContextResponseDto,
  SeriesImportContextResponseDto,
  MovieImportContextResponseDto,
  CsvRowImportContextResponseDto,
  AlbumImportContextResponseDto,
  PodcastImportContextResponseDto,
] as const;

/** What the source says about an item, by kind (rating, playtime, progress…). */
export type ImportItemContext =
  | BookImportContextResponseDto
  | GameImportContextResponseDto
  | SeriesImportContextResponseDto
  | MovieImportContextResponseDto
  | CsvRowImportContextResponseDto
  | AlbumImportContextResponseDto
  | PodcastImportContextResponseDto;
