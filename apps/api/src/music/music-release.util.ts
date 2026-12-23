import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ReleaseDatePrecision } from "@loomkeep/shared/enums";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import type { PrismaService } from "../prisma/prisma.service";
import { isItemUpcoming } from "../work/release-date.util";

/** MusicBrainz's "day" / "month" / "year", as `MusicItem` stores it. */
export function toReleasePrecision(
  precision: "day" | "month" | "year" | null,
): ReleaseDatePrecision | null {
  return precision ? (precision.toUpperCase() as ReleaseDatePrecision) : null;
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

  if (album && isItemUpcoming(album)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryAlbumNotReleased,
    );
  }
}
