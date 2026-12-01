import type {
  LibrarySagaDto,
  LibrarySagasDto,
} from "@loomkeep/shared/contracts";
import type { EntryStatus } from "@loomkeep/shared/enums";
import { MediaSummaryResponseDto } from "./media-summary-response.dto";

/** One work of a saga, in viewing order. */
export class SagaMemberResponseDto extends MediaSummaryResponseDto {
  /** ISO date of its (first) release, when the source knows it. */
  releaseDate!: string | null;

  /** AniList release format ("TV", "MOVIE", "OVA"…); null for a TMDB film. */
  format!: string | null;
  episodes!: number | null;

  /** Announced but not out yet: shown, never counted in the progress. */
  upcoming!: boolean;

  /** The viewer's effective library status, null when not tracked. */
  status!: EntryStatus | null;
}

/**
 * A film's TMDB collection, or an anime's main line on AniList (the chain of
 * prequels and sequels — side stories stay in the related works).
 */
export class MediaSagaResponseDto {
  /** Stable id of the saga, e.g. `TMDB:10194` or `ANILIST:16498`. */
  key!: string;
  title!: string;
  members!: SagaMemberResponseDto[];
}

/** `GET /media/:source/:sourceId/saga`. */
export class MediaSagaLookupResponseDto {
  /** Null when the work belongs to no saga of two works or more. */
  saga!: MediaSagaResponseDto | null;
}

export class LibrarySagaResponseDto implements LibrarySagaDto<SagaMemberResponseDto> {
  key!: string;
  title!: string;
  members!: SagaMemberResponseDto[];
  next!: SagaMemberResponseDto | null;
  seen!: number;
  released!: number;
  lastActivityAt!: string;
  finishedAt!: string | null;
}

export class LibrarySagasResponseDto implements LibrarySagasDto<SagaMemberResponseDto> {
  inProgress!: LibrarySagaResponseDto[];
  waiting!: LibrarySagaResponseDto[];
  finished!: LibrarySagaResponseDto[];
}
