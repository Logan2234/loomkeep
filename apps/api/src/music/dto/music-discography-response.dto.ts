import { MusicStatus } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";

/** One studio album of an artist, with the viewer's status. */
export class MusicDiscographyAlbumResponseDto {
  /** The release group's MusicBrainz id. */
  sourceId!: string;
  title!: string;
  year!: number | null;
  coverUrl!: string | null;

  /** Null when the album isn't in the viewer's library. */
  @ApiProperty({ enum: MusicStatus, nullable: true })
  status!: MusicStatus | null;
}

/** An album page's discography card (MUS-32): its artist's studio albums, oldest first. */
export class MusicDiscographyResponseDto {
  /** The album's first credited artist; null when none is known. */
  artist!: CreatorRefResponseDto | null;
  albums!: MusicDiscographyAlbumResponseDto[];
}

/** How far the viewer is through an artist's studio albums. */
export class LibraryArtistStudioResponseDto {
  /** Studio albums the catalog knows. */
  total!: number;

  /** Of those, the ones the viewer has listened to. */
  listened!: number;

  /** The studio album the viewer is listening to, if any. */
  listening!: MusicDiscographyAlbumResponseDto | null;

  /** The oldest studio album not listened to yet, if any. */
  next!: MusicDiscographyAlbumResponseDto | null;
}

/** An artist the viewer's library credits (MUS-32's Artists view). */
export class LibraryArtistResponseDto {
  /** The artist's MusicBrainz id. */
  id!: string;
  name!: string;
  sortName!: string;

  /** How many of the viewer's albums credit them. */
  inLibrary!: number;

  /** Up to two of those albums' covers, latest touched first. */
  coverUrls!: string[];

  /** When the viewer last touched one of their albums. */
  lastActivityAt!: string;

  /** Null without the local catalog, which alone knows a whole discography. */
  studio!: LibraryArtistStudioResponseDto | null;
}

export class LibraryArtistsResponseDto {
  /** Whether the local catalog answered: without it, no artist has a `studio`. */
  catalog!: boolean;

  /** Latest touched first. */
  artists!: LibraryArtistResponseDto[];
}
