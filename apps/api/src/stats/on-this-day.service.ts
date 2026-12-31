import { type StatsDomain } from "@loomkeep/shared/contracts";
import {
  Domain,
  type MediaType,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import {
  LOCALIZED_TITLE_SELECT,
  localizedTitle,
} from "../media/media-title.queries";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PrismaService } from "../prisma/prisma.service";
import { DomainGateService } from "../users/domain-gate.service";
import { itemHrefOrNull } from "../work/item-href.util";
import type { OnThisDayEntryResponseDto } from "./dto/on-this-day-entry-response.dto";
import { anniversaryWindow, rankByAnniversary } from "./on-this-day.util";

/**
 * The home-page widget that needs its own query: what you were on a year
 * ago ("Il y a un an"), or on the same day of each of the years before. Counting stats, so free — nothing here is premium.
 */
@Injectable()
export class OnThisDayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainGate: DomainGateService,
  ) {}

  /** The latest year first, then the closest to the day. */
  async onThisDay(
    userId: string,
    date: string,
    years = 1,
  ): Promise<OnThisDayEntryResponseDto[]> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    const byYear = await Promise.all(
      Array.from({ length: years }, (_, i) =>
        this.yearsBack(userId, enabled, date, i + 1),
      ),
    );
    return byYear.flat();
  }

  private async yearsBack(
    userId: string,
    enabled: Domain[],
    date: string,
    back: number,
  ): Promise<OnThisDayEntryResponseDto[]> {
    const { center, from, to } = anniversaryWindow(date, back);
    const within = { gte: from, lt: to };
    const entries: OnThisDayEntryResponseDto[] = [];
    const push = (
      domain: StatsDomain,
      work: { title: string; imageUrl: string | null; href: string | null },
      kind: OnThisDayEntryResponseDto["kind"],
      at: Date,
      count = 1,
    ) => entries.push({ domain, ...work, kind, date: at.toISOString(), count });
    const inWindow = (at: Date | null): at is Date =>
      !!at && at >= from && at < to;

    const tasks: Promise<void>[] = [];

    if (enabled.includes(Domain.MEDIA)) {
      tasks.push(
        (async () => {
          const watches = await this.prisma.episodeWatch.findMany({
            where: { userId, watchedAt: within },
            select: {
              watchedAt: true,
              user: { select: { locale: true } },
              episode: {
                select: {
                  season: {
                    select: {
                      mediaItem: {
                        select: {
                          id: true,
                          ...LOCALIZED_TITLE_SELECT,
                          coverUrl: true,
                          type: true,
                          ...CANONICAL_EXTERNAL_ID_SELECT,
                        },
                      },
                    },
                  },
                },
              },
            },
          });
          // One line per show, dated by its last episode that week.
          const byShow = new Map<
            string,
            {
              item: (typeof watches)[number]["episode"]["season"]["mediaItem"];
              locale: string;
              at: Date;
              count: number;
            }
          >();

          for (const watch of watches) {
            const item = watch.episode.season.mediaItem;
            const at = watch.watchedAt!;
            const seen = byShow.get(item.id);
            if (seen) {
              seen.count++;
              if (at > seen.at) seen.at = at;
            } else
              byShow.set(item.id, {
                item,
                locale: watch.user.locale,
                at,
                count: 1,
              });
          }

          for (const { item, locale, at, count } of byShow.values()) {
            push(Domain.MEDIA, mediaWork(item, locale), "watched", at, count);
          }

          const movies = await this.prisma.mediaEntry.findMany({
            where: {
              userId,
              mediaItem: { type: "MOVIE" },
              OR: [
                { finishedAt: within },
                { replays: { some: { finishedAt: within } } },
              ],
            },
            select: {
              finishedAt: true,
              replays: {
                where: { finishedAt: within },
                select: { finishedAt: true },
              },
              user: { select: { locale: true } },
              mediaItem: {
                select: {
                  ...LOCALIZED_TITLE_SELECT,
                  coverUrl: true,
                  type: true,
                  ...CANONICAL_EXTERNAL_ID_SELECT,
                },
              },
            },
          });

          for (const movie of movies) {
            const at = inWindow(movie.finishedAt)
              ? movie.finishedAt
              : movie.replays[0]!.finishedAt!;
            push(
              Domain.MEDIA,
              mediaWork(movie.mediaItem, movie.user.locale),
              "watched",
              at,
            );
          }
        })(),
      );
    }

    if (enabled.includes(Domain.GAMES)) {
      tasks.push(
        (async () => {
          const games = await this.prisma.gameEntry.findMany({
            where: {
              userId,
              OR: [
                { startedAt: within },
                { finishedAt: within },
                {
                  playthroughs: {
                    some: {
                      status: TrackingCycleStatus.COMPLETED,
                      finishedAt: within,
                    },
                  },
                },
              ],
            },
            select: {
              startedAt: true,
              finishedAt: true,
              playthroughs: {
                where: {
                  status: TrackingCycleStatus.COMPLETED,
                  finishedAt: within,
                },
                select: { finishedAt: true },
              },
              gameItem: {
                select: {
                  title: true,
                  coverUrl: true,
                  ...CANONICAL_EXTERNAL_ID_SELECT,
                },
              },
            },
          });

          for (const game of games) {
            const work = {
              title: game.gameItem.title,
              imageUrl: game.gameItem.coverUrl,
              href: itemHrefOrNull("GAMES", game.gameItem),
            };
            pushTimeline(
              push,
              Domain.GAMES,
              work,
              { ...game, replays: game.playthroughs },
              inWindow,
            );
          }
        })(),
      );
    }

    if (enabled.includes(Domain.BOOKS)) {
      tasks.push(
        (async () => {
          const books = await this.prisma.bookEntry.findMany({
            where: {
              userId,
              OR: [
                { startedAt: within },
                { finishedAt: within },
                {
                  readings: {
                    some: {
                      status: TrackingCycleStatus.COMPLETED,
                      finishedAt: within,
                    },
                  },
                },
              ],
            },
            select: {
              startedAt: true,
              finishedAt: true,
              readings: {
                where: {
                  status: TrackingCycleStatus.COMPLETED,
                  finishedAt: within,
                },
                select: { finishedAt: true },
              },
              bookItem: {
                select: {
                  title: true,
                  coverUrl: true,
                  ...CANONICAL_EXTERNAL_ID_SELECT,
                },
              },
            },
          });

          for (const book of books) {
            const work = {
              title: book.bookItem.title,
              imageUrl: book.bookItem.coverUrl,
              href: itemHrefOrNull("BOOKS", book.bookItem),
            };
            pushTimeline(
              push,
              Domain.BOOKS,
              work,
              { ...book, replays: book.readings },
              inWindow,
            );
          }
        })(),
      );
    }

    if (enabled.includes(Domain.MUSIC)) {
      tasks.push(
        (async () => {
          const albums = await this.prisma.musicEntry.findMany({
            where: {
              userId,
              OR: [
                { startedAt: within },
                { finishedAt: within },
                { relistens: { some: { finishedAt: within } } },
              ],
            },
            select: {
              startedAt: true,
              finishedAt: true,
              relistens: { select: { finishedAt: true } },
              musicItem: {
                select: {
                  title: true,
                  coverUrl: true,
                  ...CANONICAL_EXTERNAL_ID_SELECT,
                },
              },
            },
          });

          for (const album of albums) {
            const work = {
              title: album.musicItem.title,
              imageUrl: album.musicItem.coverUrl,
              href: itemHrefOrNull("MUSIC", album.musicItem),
            };
            pushTimeline(
              push,
              Domain.MUSIC,
              work,
              { ...album, replays: album.relistens },
              inWindow,
            );
          }
        })(),
      );
    }

    if (enabled.includes(Domain.PODCASTS)) {
      tasks.push(
        (async () => {
          const listens = await this.prisma.podcastListen.findMany({
            where: { userId, listenedAt: within },
            orderBy: { listenedAt: "desc" },
            select: {
              listenedAt: true,
              episode: {
                select: {
                  podcastItem: {
                    select: {
                      id: true,
                      title: true,
                      coverUrl: true,
                      ...CANONICAL_EXTERNAL_ID_SELECT,
                    },
                  },
                },
              },
            },
          });
          // One line per show, dated by its last episode that week.
          const byShow = Map.groupBy(
            listens,
            (listen) => listen.episode.podcastItem.id,
          );

          for (const [latest, ...others] of byShow.values()) {
            const show = latest.episode.podcastItem;
            push(
              Domain.PODCASTS,
              {
                title: show.title,
                imageUrl: podcastCoverUrl(show.coverUrl),
                href: itemHrefOrNull("PODCASTS", show),
              },
              "listened",
              latest.listenedAt!,
              others.length + 1,
            );
          }
        })(),
      );
    }

    await Promise.all(tasks);
    return rankByAnniversary(entries, center);
  }
}

function mediaWork(
  item: {
    title: string;
    translations: { locale: string; title: string }[];
    coverUrl: string | null;
    type: MediaType;
    canonicalSource: string;
    externalIds: { source: string; externalId: string }[];
  },
  locale: string,
) {
  return {
    title: localizedTitle(item, locale),
    imageUrl: item.coverUrl,
    href: itemHrefOrNull("MEDIA", item),
  };
}

// A finish (first or replay) says more than a start, so a work both started
// and finished that week shows once, as finished.
function pushTimeline(
  push: (
    domain: StatsDomain,
    work: { title: string; imageUrl: string | null; href: string | null },
    kind: OnThisDayEntryResponseDto["kind"],
    at: Date,
  ) => void,
  domain: StatsDomain,
  work: { title: string; imageUrl: string | null; href: string | null },
  entry: {
    startedAt: Date | null;
    finishedAt: Date | null;
    replays: { finishedAt: Date | null }[];
  },
  inWindow: (at: Date | null) => at is Date,
) {
  const finished = inWindow(entry.finishedAt)
    ? entry.finishedAt
    : entry.replays.map(({ finishedAt }) => finishedAt).find(inWindow);
  if (finished) push(domain, work, "finished", finished);
  else if (inWindow(entry.startedAt))
    push(domain, work, "started", entry.startedAt);
}
