import type { BookStatus } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { mapWithConcurrency } from "../common/concurrency.util";
import { DAY_MS } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import {
  listSagasByProgress,
  sagaDates,
  type SagaListFilters,
} from "../work/saga-list.util";
import {
  completedSagaWorks,
  type SagaStatusReader,
} from "../work/saga-progress.util";
import type {
  BookSagaMemberResponseDto,
  BookSagaResponseDto,
  LibraryBookSagasResponseDto,
} from "./dto/book-saga-response.dto";
import type { ProviderBookSeries } from "./providers/book-provider.types";
import { OpenLibraryProvider } from "./providers/open-library.provider";

// A published series rarely changes; an announced volume shows up within
// this, read again in the background once a saved series is older.
const SERIES_TTL_MS = 7 * DAY_MS;

const BOOK_SAGA_STATUS: SagaStatusReader<BookSagaMemberResponseDto> = {
  isSeen: (m) => m.status === "READ",
  isDropped: (m) => m.status === "DROPPED",
};

export interface LibraryBookSagaFilters extends SagaListFilters {
  lang?: string;
}

/**
 * Book series as the reader sees them: the one on a book's page, and the
 * ones started across their library. Each series is read from Open Library
 * once per language and saved (`BookSeries`), so a restart doesn't make the
 * sagas view wait on one search per series again.
 */
@Injectable()
export class BookSagaService {
  private readonly logger = new Logger(BookSagaService.name);
  // Series being read again in the background, so a busy view asks once.
  private readonly refreshing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly openLibrary: OpenLibraryProvider,
  ) {}

  async getSaga(
    userId: string,
    seriesKey: string,
    lang?: string,
  ): Promise<BookSagaResponseDto | null> {
    const series = await this.read(seriesKey, lang);
    if (!series) return null;

    const ids = series.members.map((m) => m.sourceId);
    const [statuses] = await Promise.all([
      this.statusesBySourceId(userId, ids),
      this.rememberMembership(ids, seriesKey),
    ]);
    return {
      key: series.key,
      title: series.title,
      members: series.members.map((m) => ({
        ...m,
        status: statuses.get(m.sourceId) ?? null,
      })),
    };
  }

  /**
   * The series `seriesKey` once the reader has finished it — every volume
   * read — with how many volumes it counts; null otherwise.
   */
  async completed(
    userId: string,
    seriesKey: string,
  ): Promise<{ title: string; works: number } | null> {
    const saga = await this.getSaga(userId, seriesKey);
    if (!saga) return null;
    const works = completedSagaWorks(saga.members, BOOK_SAGA_STATUS);
    return works === null ? null : { title: saga.title, works };
  }

  /** The series of the reader's library: started, then finished. */
  async listSagas(
    userId: string,
    filters: LibraryBookSagaFilters = {},
  ): Promise<LibraryBookSagasResponseDto> {
    const entries = await this.prisma.bookEntry.findMany({
      where: { userId, bookItem: { seriesKey: { not: null } } },
      select: {
        updatedAt: true,
        finishedAt: true,
        bookItem: { select: { seriesKey: true } },
      },
    });
    const dates = sagaDates(
      entries.map(({ bookItem, ...entry }) => ({
        ...entry,
        key: bookItem.seriesKey!,
      })),
    );

    const series = await this.readMany([...dates.keys()], filters.lang);
    const statuses = await this.statusesBySourceId(
      userId,
      series.flatMap((s) => s.members.map((m) => m.sourceId)),
    );
    return listSagasByProgress(
      series.map(({ key, title, members }) => ({
        key,
        title,
        members: members.map((m) => ({
          ...m,
          status: statuses.get(m.sourceId) ?? null,
        })),
      })),
      dates,
      BOOK_SAGA_STATUS,
      filters,
    );
  }

  private async read(
    seriesKey: string,
    lang = "en",
  ): Promise<ProviderBookSeries | null> {
    const saved = await this.prisma.bookSeries.findUnique({
      where: { key_locale: { key: seriesKey, locale: lang } },
    });
    if (!saved) return this.fetch(seriesKey, lang);
    this.refreshIfStale(saved);
    return saved.series as ProviderBookSeries | null;
  }

  /** The series saved, and the ones never read in this language asked for now. */
  private async readMany(
    seriesKeys: string[],
    lang = "en",
  ): Promise<ProviderBookSeries[]> {
    const saved = await this.prisma.bookSeries.findMany({
      where: { key: { in: seriesKeys }, locale: lang },
    });
    const savedKeys = new Set(saved.map((row) => row.key));
    saved.forEach((row) => this.refreshIfStale(row));

    const fetched = await mapWithConcurrency(
      seriesKeys.filter((key) => !savedKeys.has(key)),
      4,
      (key) =>
        this.fetch(key, lang).catch((err) => {
          this.logger.warn(`Series read failed: ${key}`, err);
          return null;
        }),
    );
    return [
      ...saved.map((row) => row.series as ProviderBookSeries | null),
      ...fetched,
    ].filter((series): series is ProviderBookSeries => series !== null);
  }

  private async fetch(
    seriesKey: string,
    lang: string,
  ): Promise<ProviderBookSeries | null> {
    const series = await this.openLibrary.getSeries(seriesKey, lang);
    const data = {
      series: (series as Prisma.InputJsonValue | null) ?? Prisma.DbNull,
      fetchedAt: new Date(),
    };
    await this.prisma.bookSeries.upsert({
      where: { key_locale: { key: seriesKey, locale: lang } },
      create: { key: seriesKey, locale: lang, ...data },
      update: data,
    });
    return series;
  }

  private refreshIfStale(saved: {
    key: string;
    locale: string;
    fetchedAt: Date;
  }): void {
    const id = `${saved.key}:${saved.locale}`;
    if (Date.now() - saved.fetchedAt.getTime() < SERIES_TTL_MS) return;
    if (this.refreshing.has(id)) return;

    this.refreshing.add(id);
    this.fetch(saved.key, saved.locale)
      .catch((err) => this.logger.warn(`Series refresh failed: ${id}`, err))
      .finally(() => this.refreshing.delete(id));
  }

  /** The viewer's status for each Open Library work id they track. */
  async statusesBySourceId(
    userId: string,
    sourceIds: string[],
  ): Promise<Map<string, BookStatus>> {
    if (sourceIds.length === 0) return new Map();
    const entries = await this.prisma.bookEntry.findMany({
      where: {
        userId,
        bookItem: {
          externalIds: {
            some: { source: "OPEN_LIBRARY", externalId: { in: sourceIds } },
          },
        },
      },
      select: {
        status: true,
        bookItem: {
          select: {
            externalIds: {
              where: { source: "OPEN_LIBRARY" },
              select: { externalId: true },
            },
          },
        },
      },
    });
    return new Map(
      entries.flatMap((e) =>
        e.bookItem.externalIds.map(
          (ext) => [ext.externalId, e.status] as const,
        ),
      ),
    );
  }

  /**
   * Ties the tracked volumes to their series now, for a book tracked before
   * series were read — the refresh would only get to it within a day.
   */
  private rememberMembership(sourceIds: string[], seriesKey: string) {
    return this.prisma.bookItem.updateMany({
      where: {
        seriesKey: null,
        externalIds: {
          some: { source: "OPEN_LIBRARY", externalId: { in: sourceIds } },
        },
      },
      data: { seriesKey },
    });
  }
}
