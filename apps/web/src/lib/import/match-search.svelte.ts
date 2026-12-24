import { searchBooks, searchCatalog, searchGames } from "#lib/api/client.js";
import type {
  BookSummaryDto,
  GameSummaryDto,
  ImportMatchDto,
  ImportPlanDto,
  ImportPlanItemDto,
  MediaSummaryDto,
  MusicSummaryDto,
  PodcastSummaryDto,
} from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { searchMusic } from "#lib/api/music.js";
import { searchPodcasts } from "#lib/api/podcasts.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { Domain } from "@loomkeep/shared/enums";

/** Any catalogue's search result, as the match of an import's item. */
const toMatch = (
  result: BookSummaryDto | GameSummaryDto | MusicSummaryDto,
): ImportMatchDto => ({
  source: result.source,
  sourceId: result.sourceId,
  title: result.title,
  year: result.year,
  coverUrl: result.coverUrl,
});

/** A podcast has no year: it goes on. */
const podcastToMatch = (result: PodcastSummaryDto): ImportMatchDto => ({
  source: result.source,
  sourceId: result.sourceId,
  title: result.title,
  year: null,
  coverUrl: result.coverUrl,
});

const mediaToMatch = (result: MediaSummaryDto): ImportMatchDto => ({
  source: result.source,
  sourceId: result.sourceId,
  type: result.type,
  title: result.title,
  year: result.year,
  coverUrl: result.coverUrl,
});

/** The manual search of one item's match at a time, in its own catalogue. */
export function useMatchSearch(plan: () => ImportPlanDto | null) {
  let key = $state<string | null>(null);
  let query = $state("");
  // What was last submitted: the query's key, so a slow answer to an
  // earlier search can't replace the latest one.
  let submitted = $state("");

  // A file mixing domains (the CSV) names each item's own catalogue.
  const item = $derived(
    plan()
      ?.groups.flatMap((group) => group.items)
      .find((candidate) => candidate.key === key),
  );

  const search = createApiQuery(() => {
    const q = submitted.trim();
    const domain = item?.searchDomain ?? plan()?.searchDomain ?? Domain.MEDIA;
    const mediaType = item?.searchDomain
      ? item.searchMediaType
      : plan()?.searchMediaType;
    return {
      key: keys.import.matchSearch(domain, mediaType ?? null, q),
      fetch: async (): Promise<ImportMatchDto[]> => {
        if (domain === Domain.BOOKS) {
          return (await searchBooks(q)).results.map(toMatch);
        }

        if (domain === Domain.GAMES) {
          return (await searchGames(q)).results.map(toMatch);
        }

        if (domain === Domain.MUSIC) {
          return (await searchMusic(q)).results.map(toMatch);
        }

        if (domain === Domain.PODCASTS) {
          return (await searchPodcasts(q)).results.map(podcastToMatch);
        }

        return (await searchCatalog(q, mediaType)).items.map(mediaToMatch);
      },
      enabled: key !== null && q !== "",
    };
  });

  return {
    /** The item being matched. */
    get key() {
      return key;
    },
    get query() {
      return query;
    },
    set query(value: string) {
      query = value;
    },
    get searching() {
      return submitted.trim() !== "" && search.loading;
    },
    get results() {
      return submitted.trim() === "" ? [] : (search.data ?? []);
    },
    get error() {
      return search.error;
    },
    /** Opens an item's search on its current title, or closes it. */
    toggle(target: ImportPlanItemDto, match: ImportMatchDto | null) {
      key = key === target.key ? null : target.key;
      query =
        match?.title ??
        (target.context?.kind === "game" && target.context.unknownTitle
          ? ""
          : target.sourceTitle);
      submitted = "";
    },
    run() {
      submitted = query;
    },
    close() {
      key = null;
      query = "";
      submitted = "";
    },
  };
}
