import { ErrorCode } from "@loomkeep/shared/catalog";
import { MusicStatus } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { AppException } from "../common/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { deleteOwnedReplay } from "../work/entry-lifecycle.util";
import type { AddAlbumRelistenDto } from "./dto/add-album-relisten.dto";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import { MusicBrowseService } from "./music-browse.service";
import { MusicLibraryService } from "./music-library.service";
import {
  AlbumRelistenLoggedEvent,
  AlbumRelistenRemovedEvent,
} from "./music.events";

/**
 * An album's listens after the first, and the removal of any of them.
 */
@Injectable()
export class RelistenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
    private readonly library: MusicLibraryService,
    private readonly musicBrowse: MusicBrowseService,
  ) {}

  /** Logs a listen of an album beyond its first one. */
  async addRelisten(
    userId: string,
    entryId: string,
    dto: AddAlbumRelistenDto,
  ): Promise<MusicEntryResponseDto> {
    const entry = await this.library.assertEntryOwnership(userId, entryId);

    if (entry.status !== MusicStatus.LISTENED) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryRelistenNotListened,
      );
    }

    const relisten = await this.prisma.musicRelisten.create({
      data: {
        musicEntryId: entryId,
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : undefined,
      },
    });
    await this.eventBus.emitAsync(
      AlbumRelistenLoggedEvent.NAME,
      new AlbumRelistenLoggedEvent(userId, relisten.id),
    );

    return this.musicBrowse.getEntry(userId, entryId);
  }

  /**
   * Takes back the first listen: the oldest relisten becomes the first one,
   * or, with none, the album goes back to listen.
   */
  async removeFirstListen(
    userId: string,
    entryId: string,
  ): Promise<MusicEntryResponseDto> {
    const entry = await this.library.assertEntryOwnership(userId, entryId);

    if (entry.status !== MusicStatus.LISTENED) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryRelistenNotListened,
      );
    }

    const oldest = await this.prisma.musicRelisten.findFirst({
      where: { musicEntryId: entryId },
      orderBy: { finishedAt: "asc" },
      select: { id: true, finishedAt: true },
    });

    if (!oldest) {
      return this.library.updateEntry(userId, entryId, {
        status: MusicStatus.TO_LISTEN,
        finishedAt: null,
      });
    }

    // Revoked first, as deleteRelisten does: a retry then still reaches it.
    await this.eventBus.emitAsync(
      AlbumRelistenRemovedEvent.NAME,
      new AlbumRelistenRemovedEvent(userId, oldest.id),
    );
    await this.prisma.$transaction([
      this.prisma.musicEntry.update({
        where: { id: entryId },
        data: { finishedAt: oldest.finishedAt },
      }),
      this.prisma.musicRelisten.delete({ where: { id: oldest.id } }),
    ]);
    return this.musicBrowse.getEntry(userId, entryId);
  }

  async deleteRelisten(userId: string, relistenId: string): Promise<void> {
    await deleteOwnedReplay({
      userId,
      replayId: relistenId,
      revoke: () =>
        this.eventBus.emitAsync(
          AlbumRelistenRemovedEvent.NAME,
          new AlbumRelistenRemovedEvent(userId, relistenId),
        ),
      findOwnerId: async () =>
        (
          await this.prisma.musicRelisten.findUnique({
            where: { id: relistenId },
            select: { musicEntry: { select: { userId: true } } },
          })
        )?.musicEntry.userId ?? null,
      remove: () =>
        this.prisma.musicRelisten.delete({ where: { id: relistenId } }),
    });
  }
}
