import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ReleaseDatePrecision } from "@loomkeep/shared/enums";
import { gameReleaseAlertDay, isGameUpcoming } from "@loomkeep/shared/rules";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { utcDateKey } from "../common/date.util";
import type { PrismaService } from "../prisma/prisma.service";

// An album follows the games' release rules (MUS-34): out from the first day
// of its period, and a reminder only on a day or a month.

interface DatedAlbum {
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
}

/** MusicBrainz's "day" / "month" / "year", as `MusicItem` stores it. */
export function toReleasePrecision(
  precision: "day" | "month" | "year" | null,
): ReleaseDatePrecision | null {
  return precision ? (precision.toUpperCase() as ReleaseDatePrecision) : null;
}

/** Whether an album isn't out yet. */
export function isAlbumUpcoming(album: DatedAlbum): boolean {
  return isGameUpcoming(
    album.releaseDate ? utcDateKey(album.releaseDate) : null,
    album.releaseDatePrecision,
  );
}

/** The day its release reminder goes off; null while only its year is known. */
export function albumReleaseAlertDay(album: DatedAlbum): string | null {
  return gameReleaseAlertDay(
    album.releaseDate ? utcDateKey(album.releaseDate) : null,
    album.releaseDatePrecision,
  );
}

/** Listening to or rating an album waits for its release; owning it doesn't (pre-orders). */
export async function assertAlbumReleased(
  prisma: PrismaService,
  musicItemId: string,
): Promise<void> {
  const album = await prisma.musicItem.findUnique({
    where: { id: musicItemId },
    select: { releaseDate: true, releaseDatePrecision: true },
  });

  if (album && isAlbumUpcoming(album)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryAlbumNotReleased,
    );
  }
}
