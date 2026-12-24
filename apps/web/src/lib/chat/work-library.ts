import {
  upsertBookEntry,
  upsertGameEntry,
  upsertLibraryEntry,
  upsertMusicEntry,
  upsertPodcastEntry,
} from "#lib/api/client.js";
import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
import {
  type ListItemTargetType,
  type MessageWorkKind,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import { parseWorkPath } from "@loomkeep/shared/rules";

const DOMAIN_OF: Record<MessageWorkKind, Domain> = {
  MOVIE: Domain.MEDIA,
  SERIES: Domain.MEDIA,
  ANIME: Domain.MEDIA,
  GAME: Domain.GAMES,
  BOOK: Domain.BOOKS,
  MUSIC: Domain.MUSIC,
  PODCAST: Domain.PODCASTS,
};

/** The domain a work belongs to: off, its page can't open. */
export function workDomain(kind: MessageWorkKind): Domain {
  return DOMAIN_OF[kind];
}

/** The list target a work's library entry points at. */
export interface WorkTarget {
  targetType: ListItemTargetType;
  targetId: string;
}

/**
 * Adds a work from a card to the viewer's library, where each domain starts
 * it: to watch, to play, to read, to listen — as a saga's "Add" does. Answers
 * the catalogue item it now tracks, which is what a list holds.
 */
export async function addWorkToLibrary(
  work: Pick<MessageWorkDto, "href">,
): Promise<WorkTarget | null> {
  const page = parseWorkPath(work.href);
  if (!page) return null;
  const { sourceId } = page;

  if (page.domain === "MEDIA") {
    const entry = await upsertLibraryEntry({
      source: "TMDB",
      sourceId,
      type: page.type,
      status: "PLANNED",
    });
    return { targetType: "MEDIA", targetId: entry.mediaItem.id };
  }

  if (page.domain === "GAMES") {
    const entry = await upsertGameEntry({
      source: "IGDB",
      sourceId,
      status: "BACKLOG",
    });
    return { targetType: "GAME", targetId: entry.game.id };
  }

  if (page.domain === "BOOKS") {
    const entry = await upsertBookEntry({
      source: "OPEN_LIBRARY",
      sourceId,
      status: "TO_READ",
    });
    return { targetType: "BOOK", targetId: entry.book.id };
  }

  if (page.domain === "MUSIC") {
    const entry = await upsertMusicEntry({
      source: "MUSICBRAINZ",
      sourceId,
      status: "TO_LISTEN",
    });
    return { targetType: "MUSIC", targetId: entry.album.id };
  }

  const entry = await upsertPodcastEntry({
    source: "PODCAST_INDEX",
    sourceId,
    status: "TO_LISTEN",
  });
  return { targetType: "PODCAST", targetId: entry.podcast.id };
}
