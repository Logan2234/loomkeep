import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { assertEntryOwnership } from "../work/entry-lifecycle.util";
import type { GameEntryAddonResponseDto } from "./dto/game-related-response.dto";
import type { SetGameEntryAddonDto } from "./dto/set-game-entry-addon.dto";

const ADDON_SELECT = { sourceId: true, finished: true } as const;

/**
 * The add-ons of a library game the player owns (CRE-10). Which add-ons a
 * game has stays live (IGDB); only "owned" (the row) and "finished" are kept.
 */
@Injectable()
export class GameEntryAddonService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    entryId: string,
  ): Promise<GameEntryAddonResponseDto[]> {
    await this.ownedEntry(userId, entryId);
    return this.prisma.gameEntryAddon.findMany({
      where: { gameEntryId: entryId },
      select: ADDON_SELECT,
      orderBy: { createdAt: "asc" },
    });
  }

  async set(
    userId: string,
    entryId: string,
    sourceId: string,
    dto: SetGameEntryAddonDto,
  ): Promise<GameEntryAddonResponseDto> {
    await this.ownedEntry(userId, entryId);
    assertIgdbId(sourceId);
    return this.prisma.gameEntryAddon.upsert({
      where: { gameEntryId_sourceId: { gameEntryId: entryId, sourceId } },
      create: {
        gameEntryId: entryId,
        sourceId,
        title: dto.title,
        finished: dto.finished,
      },
      update: { title: dto.title, finished: dto.finished },
      select: ADDON_SELECT,
    });
  }

  async remove(
    userId: string,
    entryId: string,
    sourceId: string,
  ): Promise<void> {
    await this.ownedEntry(userId, entryId);
    await this.prisma.gameEntryAddon.deleteMany({
      where: { gameEntryId: entryId, sourceId },
    });
  }

  private ownedEntry(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        select: { userId: true },
      }),
    );
  }
}

function assertIgdbId(sourceId: string): void {
  if (!/^[1-9]\d{0,9}$/.test(sourceId)) {
    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.CatalogItemNotFound,
      undefined,
      `Not an IGDB id: ${sourceId}`,
    );
  }
}
