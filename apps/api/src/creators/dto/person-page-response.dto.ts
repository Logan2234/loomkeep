import {
  CreatorCreditKind,
  CreatorGroupKey,
  CreatorSource,
  GAME_VERSION_KINDS,
  type GameVersionKind,
} from "@loomkeep/shared/contracts";
import {
  BookStatus,
  Domain,
  EntryStatus,
  GameStatus,
  MediaType,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

export class CreatorSeriesRefResponseDto {
  key!: string;
  name!: string;

  /** Whole-number place in the series. */
  position!: number;
}

/**
 * One work in a creator's group, with every job they hold on it within that
 * group ("Screenplay" and "Story" both sit under Writing).
 */
export class CreatorWorkResponseDto {
  /** MEDIA for a TMDB person's works, BOOKS for an author's, GAMES for an IGDB company's. */
  @ApiProperty({ enum: [Domain.MEDIA, Domain.BOOKS, Domain.GAMES] })
  domain!: "MEDIA" | "BOOKS" | "GAMES";

  /** MOVIE or SERIES for a TMDB person; null for a book or a game. */
  @ApiProperty({ enum: MediaType, nullable: true })
  type!: MediaType | null;

  sourceId!: string;
  title!: string;
  year!: number | null;

  /** Release or first air date ("2021-09-15"), when known. */
  releaseDate!: string | null;
  coverUrl!: string | null;
  isAdult!: boolean;

  /** Crew jobs held on the work ("Director", "Screenplay"); empty for acting. */
  jobs!: string[];

  /** Character played, for acting; "Self" for an appearance as oneself. */
  character!: string | null;

  /** Episodes credited on a series, when the source counts them. */
  episodeCount!: number | null;

  /** The source's genre ids (TMDB: 99 is documentary). */
  genreIds!: number[];

  /** Not released yet. */
  upcoming!: boolean;

  @ApiProperty({ enum: CreatorCreditKind })
  kind!: CreatorCreditKind;

  /** How many editions a book has: how widely it was published. Null for a film or series. */
  editionCount!: number | null;

  /** The book's series and its place in it, when the source knows one. */
  series!: CreatorSeriesRefResponseDto | null;

  /** Remake, remaster…, for a game; null for an original game and any other work. */
  @ApiProperty({ enum: GAME_VERSION_KINDS, nullable: true })
  versionKind!: GameVersionKind | null;

  // A film's, a book's or a game's: the status sets share most values.
  @ApiProperty({
    enum: [
      ...new Set([
        ...Object.values(EntryStatus),
        ...Object.values(BookStatus),
        ...Object.values(GameStatus),
      ]),
    ],
    nullable: true,
  })

  /** The viewer's status for the work; null when it's not in their library. */
  status!: EntryStatus | BookStatus | GameStatus | null;
}

export class CreatorGroupResponseDto {
  @ApiProperty({ enum: CreatorGroupKey })
  key!: CreatorGroupKey;

  /** Oldest first; undated works last. */
  works!: CreatorWorkResponseDto[];
}

/** A person's page: identity, then their works grouped by role. */
export class PersonPageResponseDto {
  @ApiProperty({ enum: CreatorSource })
  source!: CreatorSource;

  id!: string;
  name!: string;
  photoUrl!: string | null;

  /** Biography in the viewer's language when the source has it. */
  description!: string | null;

  /** ISO date of birth, or just its year ("1948") when that's all the source knows. */
  birthday!: string | null;
  deathday!: string | null;
  placeOfBirth!: string | null;

  /** The group the source says they're best known for. */
  @ApiProperty({ enum: CreatorGroupKey, nullable: true })
  knownFor!: CreatorGroupKey | null;

  /** Other spellings and transliterations of the name. */
  alsoKnownAs!: string[];
  imdbId!: string | null;
  wikidataId!: string | null;
  homepage!: string | null;

  /** The `knownFor` group first, then the one with the most works (appearances and mentions left out). */
  groups!: CreatorGroupResponseDto[];

  /** Books left out for having too few editions, counted to point at the source. 0 for a TMDB person. */
  rareCount!: number;
}
