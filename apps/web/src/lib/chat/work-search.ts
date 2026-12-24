import { getBookDetail } from "#lib/api/books.js";
import { getMediaDetail } from "#lib/api/catalog.js";
import { getGameDetail } from "#lib/api/games.js";
import type {
  BookSummaryDto,
  GameSummaryDto,
  MediaSummaryDto,
  MessageWorkDto,
  MusicSummaryDto,
  PodcastSummaryDto,
  WorkSearchResultDto,
} from "#lib/api/generated/contracts.js";
import { resolveLink } from "#lib/api/links.js";
import { getMusicDetail } from "#lib/api/music.js";
import { getPodcastDetail } from "#lib/api/podcasts.js";
import { parseWorkPath, workPath } from "@loomkeep/shared/rules";

export const mediaWork = (media: MediaSummaryDto): MessageWorkDto => ({
  kind: media.type,
  title: media.title,
  imageUrl: media.coverUrl,
  href: workPath({
    domain: "MEDIA",
    type: media.type,
    sourceId: media.sourceId,
  }),
  year: media.year,
  // Only cards in sent messages say whether the viewer tracks the work.
  inLibrary: false,
});

export const gameWork = (game: GameSummaryDto): MessageWorkDto => ({
  kind: "GAME",
  title: game.title,
  imageUrl: game.coverUrl,
  href: workPath({ domain: "GAMES", sourceId: game.sourceId }),
  year: game.year,
  inLibrary: false,
});

export const bookWork = (book: BookSummaryDto): MessageWorkDto => ({
  kind: "BOOK",
  title: book.title,
  imageUrl: book.coverUrl,
  href: workPath({ domain: "BOOKS", sourceId: book.sourceId }),
  year: book.year,
  inLibrary: false,
});

export const musicWork = (album: MusicSummaryDto): MessageWorkDto => ({
  kind: "MUSIC",
  title: album.title,
  imageUrl: album.coverUrl,
  href: workPath({ domain: "MUSIC", sourceId: album.sourceId }),
  year: album.year,
  inLibrary: false,
});

export const podcastWork = (podcast: PodcastSummaryDto): MessageWorkDto => ({
  kind: "PODCAST",
  title: podcast.title,
  imageUrl: podcast.coverUrl,
  href: workPath({ domain: "PODCASTS", sourceId: podcast.sourceId }),
  year: null,
  inLibrary: false,
});

/**
 * `/reco` and `#`: the works a search found, across the domains the user
 * keeps on. 18+ titles are left out: they never become a card.
 */
export const foundWorks = ({ items }: WorkSearchResultDto): MessageWorkDto[] =>
  items
    .filter((hit) => !hit.isAdult)
    .map((hit) => ({
      kind: hit.kind,
      title: hit.title,
      imageUrl: hit.imageUrl,
      href: hit.href,
      year: hit.year,
      inLibrary: false,
    }));

/**
 * The card a link will turn into once the message is sent, or null. Read
 * live from the catalogue: a link merely typed caches nothing.
 */
export async function previewLinkedWork(
  url: string,
): Promise<MessageWorkDto | null> {
  const { match } = await resolveLink(url);
  const page = match && parseWorkPath(match.href);
  if (!page) return null;
  const { sourceId } = page;

  if (page.domain === "MEDIA") {
    const detail = await getMediaDetail(page.type, sourceId);
    return detail.isAdult ? null : mediaWork(detail);
  }

  if (page.domain === "GAMES") {
    const detail = await getGameDetail("igdb", sourceId);
    return detail.isAdult ? null : gameWork(detail);
  }

  if (page.domain === "BOOKS") {
    const detail = await getBookDetail("open_library", sourceId);
    return detail.isAdult ? null : bookWork(detail);
  }

  if (page.domain === "MUSIC") {
    return musicWork(await getMusicDetail("musicbrainz", sourceId));
  }

  return podcastWork(await getPodcastDetail("podcast_index", sourceId));
}
