import { MusicOwnershipStatus, type MusicSource } from "@loomkeep/shared/enums";
import type { MusicExternalId, MusicItem, Prisma } from "@prisma/client";
import { yearOf } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import {
  isLoanActive,
  LOAN_INCLUDE,
  loanFields,
} from "../work/entry-loan.util";
import type { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import type { MusicItemResponseDto } from "./dto/music-item-response.dto";

export const ENTRY_INCLUDE = {
  musicItem: { include: { externalIds: true } },
  relistens: { orderBy: { finishedAt: "desc" } },
  favoriteTracks: { select: { recordingId: true } },
  ...LOAN_INCLUDE,
} satisfies Prisma.MusicEntryInclude;

export type EntryWithAlbum = Prisma.MusicEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

function toMusicItemDto(
  album: MusicItem & { externalIds: MusicExternalId[] },
): MusicItemResponseDto {
  return {
    id: album.id,
    title: album.title,
    artists: album.artists,
    coverUrl: album.coverUrl,
    albumType: album.albumType,
    canonicalSource: album.canonicalSource as MusicSource,
    sourceId: canonicalExternalId(album, album.externalIds),
    releaseYear: yearOf(album.releaseDate),
  };
}

export function toEntryDto(
  entry: EntryWithAlbum,
  rating: number | null,
): MusicEntryResponseDto {
  return {
    id: entry.id,
    album: toMusicItemDto(entry.musicItem),
    status: entry.status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    relistens: entry.relistens.map((relisten) => ({
      id: relisten.id,
      finishedAt: relisten.finishedAt.toISOString(),
    })),
    favoriteTrackIds: entry.favoriteTracks.map((track) => track.recordingId),
    createdAt: entry.createdAt.toISOString(),
    ownershipStatus: entry.ownershipStatus as MusicOwnershipStatus,
    ownershipSource: entry.ownershipSource,
    ...loanFields(entry),
    loanActive: isLoanActive(entry),
    releaseAlertsEnabled: entry.releaseReminderAt !== null,
  };
}
