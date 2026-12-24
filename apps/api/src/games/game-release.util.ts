import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import type { PrismaService } from "../prisma/prisma.service";
import { isItemUpcoming } from "../work/release-date.util";

/** Playing, owning or rating a game waits for its release. */
export async function assertGameReleased(
  prisma: PrismaService,
  gameItemId: string,
): Promise<void> {
  const game = await prisma.gameItem.findUnique({
    where: { id: gameItemId },
    select: { releaseDate: true, releaseDatePrecision: true },
  });

  if (game && isItemUpcoming(game)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.LibraryGameNotReleased,
    );
  }
}
