import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  MEDIA_FILTER_STATUSES,
  SAVED_VIEW_LIMITS,
  type SavedViewDomain,
} from "@loomkeep/shared/contracts";
import {
  BookStatus,
  GameStatus,
  MusicStatus,
  PodcastStatus,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Prisma, SavedView } from "@prisma/client";
import { lockFor } from "../common/advisory-lock.util";
import { AppException } from "../common/app.exception";
import { toJsonInput } from "../common/json.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { PrismaService } from "../prisma/prisma.service";
import type {
  CreateSavedViewBody,
  SavedViewFiltersResponseDto,
  SavedViewResponseDto,
  UpdateSavedViewBody,
} from "./dto/saved-view.dto";

/** The statuses each library filters on — media adds its derived DORMANT and GHOST. */
const STATUSES: Record<SavedViewDomain, readonly string[]> = {
  MEDIA: MEDIA_FILTER_STATUSES,
  GAMES: Object.values(GameStatus),
  BOOKS: Object.values(BookStatus),
  MUSIC: Object.values(MusicStatus),
  PODCASTS: Object.values(PodcastStatus),
};

/**
 * Keeps only what the domain's list understands, so that applying a view
 * never sends a status its list can't filter on.
 */
function understoodFilters(
  domain: SavedViewDomain,
  filters: SavedViewFiltersResponseDto,
): Prisma.InputJsonValue {
  const understood: SavedViewFiltersResponseDto = {
    ...filters,
    statuses: filters.statuses?.filter((s) => STATUSES[domain].includes(s)),
    types: domain === "MEDIA" ? filters.types : undefined,
    platforms: domain === "GAMES" ? filters.platforms : undefined,
    albumTypes: domain === "MUSIC" ? filters.albumTypes : undefined,
    freeToRead: domain === "BOOKS" ? filters.freeToRead : undefined,
    backlog: domain === "PODCASTS" ? filters.backlog : undefined,
    onMyServices: domain === "MEDIA" ? filters.onMyServices : undefined,
  };
  return toJsonInput(understood);
}

function toDto(row: SavedView): SavedViewResponseDto {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain as SavedViewDomain,
    filters: row.filters as SavedViewFiltersResponseDto,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SavedViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  async list(userId: string): Promise<SavedViewResponseDto[]> {
    const rows = await this.prisma.savedView.findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toDto);
  }

  async create(
    userId: string,
    body: CreateSavedViewBody,
  ): Promise<SavedViewResponseDto> {
    // Counted and written under a per-account lock: two creations at the
    // threshold would otherwise both count below it.
    const row = await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, userId, "SavedView");
      await this.assertRoomForOneMore(tx, userId);
      return tx.savedView.create({
        data: {
          userId,
          name: body.name.trim(),
          domain: body.domain,
          filters: understoodFilters(body.domain, body.filters),
        },
      });
    });
    return toDto(row);
  }

  async update(
    userId: string,
    id: string,
    body: UpdateSavedViewBody,
  ): Promise<SavedViewResponseDto> {
    const view = await this.findOwn(userId, id);
    const row = await this.prisma.savedView.update({
      where: { id: view.id },
      data: {
        name: body.name?.trim(),
        filters: body.filters
          ? understoodFilters(view.domain as SavedViewDomain, body.filters)
          : undefined,
      },
    });
    return toDto(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    const view = await this.findOwn(userId, id);
    await this.prisma.savedView.delete({ where: { id: view.id } });
  }

  /** Someone else's view is a 404 too: its id says nothing about it. */
  private async findOwn(userId: string, id: string): Promise<SavedView> {
    const view = await this.prisma.savedView.findFirst({
      where: { id, userId },
    });

    if (!view) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibrarySavedViewNotFound,
      );
    }

    return view;
  }

  /**
   * A free account keeps `SAVED_VIEW_LIMITS.free` views, any account `max`.
   * The free quota is a no-op while the `premium-features` flag is off (see
   * `EntitlementService#isEffectivelyPremium`).
   */
  private async assertRoomForOneMore(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    const count = await tx.savedView.count({ where: { userId } });

    if (count >= SAVED_VIEW_LIMITS.max) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.LibrarySavedViewLimitReached,
      );
    }

    if (
      count >= SAVED_VIEW_LIMITS.free &&
      !(await this.entitlements.isEffectivelyPremium(userId))
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.LibrarySavedViewFreeQuotaExceeded,
      );
    }
  }
}
