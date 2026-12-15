import { RealtimeEvent } from "@loomkeep/shared/contracts";
import {
  BookSource,
  CatalogSource,
  Domain,
  GameSource,
  MusicSource,
  StarterCardKind,
  type MediaType,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { BookEntryImportWriter } from "../books/book-entry-import.writer";
import { BookItemService } from "../books/book-item.service";
import { OpenLibraryProvider } from "../books/providers/open-library.provider";
import { EventsGateway } from "../events/events.gateway";
import { GameEntryImportWriter } from "../games/game-entry-import.writer";
import { GameItemService } from "../games/game-item.service";
import { IgdbProvider } from "../games/providers/igdb.provider";
import { MediaEntryImportWriter } from "../media/media-entry-import.writer";
import { MediaItemService } from "../media/media-item.service";
import { TmdbProvider } from "../media/providers/tmdb.provider";
import { MusicEntryImportWriter } from "../music/music-entry-import.writer";
import { MusicItemService } from "../music/music-item.service";
import { ListenBrainzProvider } from "../music/providers/listenbrainz.provider";
import { PrismaService } from "../prisma/prisma.service";
import { AgeGateService } from "../users/age-gate.service";
import { DomainGateService } from "../users/domain-gate.service";
import type {
  StarterAnswerBody,
  StarterCardBody,
} from "./dto/starter-answer.dto";
import type { StarterCardResponseDto } from "./dto/starter-card-response.dto";
import type { StarterDeckResponseDto } from "./dto/starter-deck-response.dto";

const STARTER_LOT_SIZE = 10;
/** How far down a catalogue's ranking a lot may look for unanswered works. */
const MAX_PAGES = 10;
const PAGE_SIZE = 50;
/**
 * A video lot deals two films, two series and an anime in turn: anime have
 * their own pile so the most-voted series don't drown them, or the reverse.
 */
const VIDEO_PATTERN: StarterCardKind[] = [
  StarterCardKind.MOVIE,
  StarterCardKind.SERIES,
  StarterCardKind.MOVIE,
  StarterCardKind.ANIME,
  StarterCardKind.SERIES,
];

type DeckDomain =
  | typeof Domain.MEDIA
  | typeof Domain.GAMES
  | typeof Domain.BOOKS
  | typeof Domain.MUSIC;

const DOMAIN_OF: Record<StarterCardKind, DeckDomain> = {
  MOVIE: Domain.MEDIA,
  SERIES: Domain.MEDIA,
  ANIME: Domain.MEDIA,
  GAME: Domain.GAMES,
  BOOK: Domain.BOOKS,
  ALBUM: Domain.MUSIC,
};

const keyOf = (card: { kind: string; sourceId: string }) =>
  `${card.kind}:${card.sourceId}`;

/**
 * The starter deck (UX-09): the best-known works of a domain, ten at a
 * time, each answered seen, to watch or not seen. Answers go through the
 * imports' writers, so like an imported row they publish nothing: no XP, no
 * activity in friends' feeds, no notification.
 */
@Injectable()
export class StarterService {
  private readonly mediaWriter: MediaEntryImportWriter;
  private readonly gameWriter: GameEntryImportWriter;
  private readonly bookWriter: BookEntryImportWriter;
  private readonly musicWriter: MusicEntryImportWriter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdb: TmdbProvider,
    private readonly igdb: IgdbProvider,
    private readonly openLibrary: OpenLibraryProvider,
    private readonly listenBrainz: ListenBrainzProvider,
    private readonly mediaItems: MediaItemService,
    private readonly gameItems: GameItemService,
    private readonly bookItems: BookItemService,
    private readonly musicItems: MusicItemService,
    private readonly domains: DomainGateService,
    private readonly ageGate: AgeGateService,
    private readonly events: EventsGateway,
  ) {
    this.mediaWriter = new MediaEntryImportWriter(prisma);
    this.gameWriter = new GameEntryImportWriter(prisma);
    this.bookWriter = new BookEntryImportWriter(prisma);
    this.musicWriter = new MusicEntryImportWriter(prisma);
  }

  /** The next lot of a domain: works the user neither tracks nor skipped. */
  async deck(
    userId: string,
    domain: DeckDomain,
    lang?: string,
  ): Promise<StarterDeckResponseDto> {
    await this.domains.assertEnabled(userId, domain);
    const [answered, lots] = await Promise.all([
      this.answeredKeys(userId, domain),
      this.prisma.starterLot.findUnique({
        where: { userId_domain: { userId, domain } },
      }),
    ]);
    const lotsFinished = lots?.finished ?? 0;

    if (domain === Domain.MEDIA) {
      return { cards: await this.videoLot(answered, lang), lotsFinished };
    }

    const page = this.rankingPage(domain, lang);

    return {
      cards: await collect(page, STARTER_LOT_SIZE, answered),
      lotsFinished,
    };
  }

  /** A page of a domain's ranking of best-known works, as cards. */
  private rankingPage(
    domain: typeof Domain.GAMES | typeof Domain.BOOKS | typeof Domain.MUSIC,
    lang?: string,
  ): (n: number) => Promise<StarterCardResponseDto[]> {
    switch (domain) {
      case Domain.GAMES:
        return async (n) =>
          (await this.igdb.mostRatedGames(n * PAGE_SIZE, PAGE_SIZE)).map(
            (game) => ({
              kind: StarterCardKind.GAME,
              sourceId: game.sourceId,
              title: game.title,
              year: game.year,
              coverUrl: game.coverUrl,
              creator: null,
            }),
          );
      case Domain.BOOKS:
        return async (n) =>
          (await this.openLibrary.mostReadPage(n + 1, PAGE_SIZE, lang)).map(
            (book) => ({
              kind: StarterCardKind.BOOK,
              sourceId: book.sourceId,
              title: book.title,
              year: book.year,
              coverUrl: book.coverUrl,
              creator: book.authors[0] ?? null,
            }),
          );
      case Domain.MUSIC:
        return async (n) =>
          (
            await this.listenBrainz.mostListenedAlbums(n * PAGE_SIZE, PAGE_SIZE)
          ).map((album) => ({
            kind: StarterCardKind.ALBUM,
            sourceId: album.sourceId,
            title: album.title,
            year: null,
            coverUrl: album.coverUrl,
            creator: album.artist,
          }));
    }
  }

  /** Counts a lot played to the end; returns how many the domain has now. */
  async finishLot(userId: string, domain: DeckDomain): Promise<number> {
    await this.domains.assertEnabled(userId, domain);
    const lots = await this.prisma.starterLot.upsert({
      where: { userId_domain: { userId, domain } },
      create: { userId, domain, finished: 1 },
      update: { finished: { increment: 1 } },
    });
    return lots.finished;
  }

  async answer(userId: string, body: StarterAnswerBody): Promise<void> {
    await this.domains.assertEnabled(userId, DOMAIN_OF[body.kind]);

    if (body.answer === "SKIP") {
      await this.prisma.starterSkip.createMany({
        data: [{ userId, kind: body.kind, sourceId: body.sourceId }],
        skipDuplicates: true,
      });
      return;
    }

    const seen = body.answer === "SEEN";
    const favorite = seen && body.favorite === true;

    switch (body.kind) {
      case StarterCardKind.MOVIE:
      case StarterCardKind.SERIES:
      case StarterCardKind.ANIME:
        await this.answerMedia(
          userId,
          body.kind,
          body.sourceId,
          seen,
          favorite,
        );
        break;
      case StarterCardKind.GAME:
        await this.answerGame(userId, body.sourceId, seen, favorite);
        break;
      case StarterCardKind.BOOK:
        await this.answerBook(userId, body.sourceId, seen, favorite);
        break;
      case StarterCardKind.ALBUM:
        await this.answerAlbum(userId, body.sourceId, seen, favorite);
        break;
    }

    // "Add a title" and "mark one complete" are onboarding steps.
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);
  }

  /**
   * Takes an answer back: the skip, or the entry the card added. The deck
   * only deals works the user doesn't track, so the entry is the card's.
   */
  async undo(userId: string, card: StarterCardBody): Promise<void> {
    await this.prisma.starterSkip.deleteMany({
      where: { userId, kind: card.kind, sourceId: card.sourceId },
    });

    if (card.kind === StarterCardKind.GAME) {
      const ref = await this.prisma.gameExternalId.findUnique({
        where: {
          source_externalId: {
            source: GameSource.IGDB,
            externalId: card.sourceId,
          },
        },
      });
      if (ref) await this.gameWriter.removeTitle(userId, ref.gameItemId);
    } else if (card.kind === StarterCardKind.BOOK) {
      const ref = await this.prisma.bookExternalId.findUnique({
        where: {
          source_externalId: {
            source: BookSource.OPEN_LIBRARY,
            externalId: card.sourceId,
          },
        },
      });
      if (ref) await this.bookWriter.removeTitle(userId, ref.bookItemId);
    } else if (card.kind === StarterCardKind.ALBUM) {
      const ref = await this.prisma.musicExternalId.findUnique({
        where: {
          source_externalId: {
            source: MusicSource.MUSICBRAINZ,
            externalId: card.sourceId,
          },
        },
      });
      if (ref) await this.musicWriter.removeTitle(userId, ref.musicItemId);
    } else {
      const ref = await this.prisma.mediaExternalId.findUnique({
        where: {
          source_externalId_type: {
            source: CatalogSource.TMDB,
            externalId: card.sourceId,
            type: card.kind,
          },
        },
      });
      if (ref) await this.mediaWriter.removeTitle(userId, ref.mediaItemId);
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);
  }

  /** Films, series and anime from their own rankings, dealt in turn. */
  private async videoLot(
    answered: Set<string>,
    lang?: string,
  ): Promise<StarterCardResponseDto[]> {
    const pile = (kind: "movie" | "series" | "anime", card: StarterCardKind) =>
      collect(
        async (n) =>
          (await this.tmdb.mostVotedPage(kind, n + 1, lang)).items.map(
            (item): StarterCardResponseDto => ({
              kind: item.type as StarterCardKind,
              sourceId: item.sourceId,
              title: item.title,
              year: item.year,
              coverUrl: item.coverUrl,
              creator: null,
            }),
          ),
        // As many as a whole lot: a pile short of works lets the others fill it.
        STARTER_LOT_SIZE,
        answered,
      ).then((cards) => ({ card, cards }));

    const piles = await Promise.all([
      pile("movie", StarterCardKind.MOVIE),
      pile("series", StarterCardKind.SERIES),
      pile("anime", StarterCardKind.ANIME),
    ]);
    const queues = new Map(piles.map((p) => [p.card, [...p.cards]]));
    const lot: StarterCardResponseDto[] = [];
    const seen = new Set<string>();

    for (let i = 0; lot.length < STARTER_LOT_SIZE; i++) {
      const preferred = queues.get(VIDEO_PATTERN[i % VIDEO_PATTERN.length])!;
      const queue = preferred.length
        ? preferred
        : [...queues.values()].find((q) => q.length);
      if (!queue) break;
      const card = queue.shift()!;
      if (seen.has(keyOf(card))) continue;
      seen.add(keyOf(card));
      lot.push(card);
    }

    return lot;
  }

  /** What the user tracks or skipped in a domain, as card keys. */
  private async answeredKeys(
    userId: string,
    domain: DeckDomain,
  ): Promise<Set<string>> {
    const skips = await this.prisma.starterSkip.findMany({
      where: { userId },
      select: { kind: true, sourceId: true },
    });
    const keys = new Set(skips.map(keyOf));

    if (domain === Domain.MEDIA) {
      const tracked = await this.prisma.mediaExternalId.findMany({
        where: {
          source: CatalogSource.TMDB,
          mediaItem: { entries: { some: { userId } } },
        },
        select: { externalId: true, type: true },
      });

      for (const ref of tracked) {
        keys.add(keyOf({ kind: ref.type, sourceId: ref.externalId }));
      }
    } else if (domain === Domain.GAMES) {
      const tracked = await this.prisma.gameExternalId.findMany({
        where: {
          source: GameSource.IGDB,
          gameItem: { entries: { some: { userId } } },
        },
        select: { externalId: true },
      });

      for (const ref of tracked) {
        keys.add(
          keyOf({ kind: StarterCardKind.GAME, sourceId: ref.externalId }),
        );
      }
    } else if (domain === Domain.MUSIC) {
      const tracked = await this.prisma.musicExternalId.findMany({
        where: {
          source: MusicSource.MUSICBRAINZ,
          musicItem: { entries: { some: { userId } } },
        },
        select: { externalId: true },
      });

      for (const ref of tracked) {
        keys.add(
          keyOf({ kind: StarterCardKind.ALBUM, sourceId: ref.externalId }),
        );
      }
    } else {
      const tracked = await this.prisma.bookExternalId.findMany({
        where: {
          source: BookSource.OPEN_LIBRARY,
          bookItem: { entries: { some: { userId } } },
        },
        select: { externalId: true },
      });

      for (const ref of tracked) {
        keys.add(
          keyOf({ kind: StarterCardKind.BOOK, sourceId: ref.externalId }),
        );
      }
    }

    return keys;
  }

  private async answerMedia(
    userId: string,
    type: MediaType,
    sourceId: string,
    seen: boolean,
    favorite: boolean,
  ): Promise<void> {
    const item = await this.mediaItems.upsertFromSource(
      CatalogSource.TMDB,
      sourceId,
      type,
    );
    await this.assertAgeAllowed(userId, item.isAdult);
    const existing = await this.mediaWriter.findForMerge(userId, item.id);

    if (type === StarterCardKind.MOVIE) {
      await this.mediaWriter.mergeMovie(userId, item.id, existing, {
        status: seen ? "COMPLETED" : "PLANNED",
        watchedAt: null,
        favorite,
        notes: undefined,
        addedAt: null,
      });
      return;
    }

    // A series' status follows its watches: "seen" is every aired episode.
    await this.mediaWriter.mergeSeries(userId, item.id, existing, {
      status: "PLANNED",
      startedAt: null,
      finishedAt: null,
      favorite,
      notes: undefined,
      ownershipStatus: undefined,
      ownershipSource: undefined,
      addedAt: null,
    });
    if (!seen) return;

    const aired = await this.prisma.episode.findMany({
      where: {
        season: { mediaItemId: item.id, number: { gt: 0 } },
        // As a bulk "completed": an undated episode counts as aired.
        OR: [{ airDate: null }, { airDate: { lte: new Date() } }],
      },
      select: { id: true },
    });
    await this.mediaWriter.watchEpisodesOnce(
      userId,
      aired.map((episode) => episode.id),
    );
  }

  private async answerGame(
    userId: string,
    sourceId: string,
    seen: boolean,
    favorite: boolean,
  ): Promise<void> {
    const item = await this.gameItems.upsertFromSource(
      GameSource.IGDB,
      sourceId,
    );
    await this.assertAgeAllowed(userId, item.isAdult);
    await this.gameWriter.addGame(userId, item.id, {
      status: seen ? "COMPLETED" : "BACKLOG",
      favorite,
    });
  }

  private async answerBook(
    userId: string,
    sourceId: string,
    seen: boolean,
    favorite: boolean,
  ): Promise<void> {
    const item = await this.bookItems.upsertFromSource(
      BookSource.OPEN_LIBRARY,
      sourceId,
    );
    await this.assertAgeAllowed(userId, item.isAdult);
    const existing = await this.bookWriter.findForMerge(userId, item.id);
    if (existing) return;

    // A finished book with a known length reads as fully progressed.
    const currentPage = seen && item.pageCount ? item.pageCount : 0;
    const entry = await this.bookWriter.write(userId, item.id, null, {
      status: seen ? "READ" : "TO_READ",
      favorite,
      currentPage,
      referencePageCount: item.pageCount,
      readingBaselinePage: currentPage,
    });

    if (seen) {
      await this.bookWriter.backfillReadings([
        {
          bookEntryId: entry.id,
          number: 1,
          status: "COMPLETED",
          referencePageCount: item.pageCount,
          baselinePage: currentPage,
          currentPage,
        },
      ]);
    }
  }

  // Undated, as a film answered seen: a swipe is no listen to count in a
  // streak or on a calendar.
  private async answerAlbum(
    userId: string,
    sourceId: string,
    seen: boolean,
    favorite: boolean,
  ): Promise<void> {
    const item = await this.musicItems.upsertFromSource(
      MusicSource.MUSICBRAINZ,
      sourceId,
    );
    await this.musicWriter.addAlbum(userId, item.id, {
      status: seen ? "LISTENED" : "TO_LISTEN",
      notes: null,
      startedAt: null,
      finishedAt: null,
      favorite,
    });
  }

  private async assertAgeAllowed(userId: string, isAdult: boolean) {
    if (!isAdult) return;
    this.ageGate.assertAdultAllowed(
      true,
      await this.ageGate.allowsAdultContent(userId),
    );
  }
}

/**
 * Walks a catalogue's ranking page by page until `wanted` works the user
 * hasn't answered are found, or the pages run out.
 */
async function collect(
  page: (n: number) => Promise<StarterCardResponseDto[]>,
  wanted: number,
  answered: Set<string>,
): Promise<StarterCardResponseDto[]> {
  const cards = new Map<string, StarterCardResponseDto>();

  for (let n = 0; n < MAX_PAGES && cards.size < wanted; n++) {
    const results = await page(n);
    if (results.length === 0) break;

    for (const card of results) {
      const key = keyOf(card);
      if (!answered.has(key) && !cards.has(key)) cards.set(key, card);
      if (cards.size === wanted) break;
    }
  }

  return [...cards.values()];
}
