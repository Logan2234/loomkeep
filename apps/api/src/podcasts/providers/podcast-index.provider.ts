import { ErrorCode } from "@loomkeep/shared/catalog";
import { PodcastEpisodeType, PodcastSource } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import { AppException } from "../../common/app.exception";
import { decodeHtmlEntities, stripTags } from "../../common/text.util";
import {
  type ProviderHttpClient,
  ProviderHttpService,
} from "../../quota/provider-http.service";
import type { PodcastSummaryResponseDto } from "../dto/podcast-summary-response.dto";
import type {
  ProviderPodcastDetails,
  ProviderPodcastEpisode,
  ProviderPodcastEpisodes,
  ProviderPodcastFeeds,
} from "./podcast-provider.types";

export const PODCAST_INDEX_API_URL = "https://api.podcastindex.org/api/1.0";

const MAX_SEARCH_RESULTS = 40;

/** The most episodes one call returns, the newest ones: nothing reaches further back. */
const MAX_EPISODES = 1000;

/**
 * The `podcast:medium` values that are shows. The index also lists music
 * albums, audiobooks, newsletters… A feed naming none is a podcast.
 */
const SHOW_MEDIA = new Set(["podcast", "video"]);

/**
 * How many shows one grouped call asks for. Undocumented: asked for 50 to 200,
 * the index answered 26 and said nothing of the others (31/12/2026).
 */
export const MAX_SHOWS_PER_CALL = 20;

/** What the feeds of a language call it: the index matches the tag as written. */
const FEED_LANGUAGES: Record<string, string> = {
  en: "en,en-us,en-gb,en-au,en-ca",
  fr: "fr,fr-fr,fr-ca,fr-be,fr-ch",
  it: "it,it-it",
};

/** The largest value of a Postgres integer. */
const MAX_INT = 2_147_483_647;

/** A feed as Podcast Index sends it: only what is read here. */
interface PodcastIndexFeed {
  /** The index's own id for the feed: a show that moves gets another. */
  id?: number;
  podcastGuid?: string | null;
  title?: string | null;
  /** The feed's address, and the one it had before moving. */
  url?: string | null;
  originalUrl?: string | null;
  author?: string | null;
  ownerName?: string | null;
  description?: string | null;
  artwork?: string | null;
  image?: string | null;
  link?: string | null;
  language?: string | null;
  /** By category id. */
  categories?: Record<string, string> | null;
  medium?: string | null;
  /** 1 once the index gave up on the feed. */
  dead?: number;
  /** Unix seconds. */
  newestItemPubdate?: number | null;
  /** "serial" or "episodic". */
  itunesType?: string | null;
}

/** An episode as Podcast Index sends it: only what is read here. */
interface PodcastIndexEpisode {
  id: number;
  guid?: string | null;
  title?: string | null;
  description?: string | null;
  link?: string | null;
  enclosureUrl?: string | null;
  /** Unix seconds. */
  datePublished?: number | null;
  /** Seconds. */
  duration?: number | null;
  /** 0 when the feed doesn't number them. */
  season?: number | null;
  episode?: number | null;
  episodeType?: string | null;
}

/**
 * Podcasts, from the Podcast Index API. Free, with a key and secret per
 * instance (PODCASTINDEX_API_KEY, PODCASTINDEX_API_SECRET). Its terms allow
 * storing what it returns, but not proxying it nor crawling it: only a
 * member's search, the shows members track and the starter deck's trending
 * ones are asked for.
 */
@Injectable()
export class PodcastIndexProvider {
  private readonly client: ProviderHttpClient;

  constructor(
    http: ProviderHttpService,
    private readonly config: ConfigService,
  ) {
    this.client = http.client({
      provider: "podcastindex",
      sourceLabel: "Podcast Index",
      identify: true,
    });
  }

  async search(query: string): Promise<PodcastSummaryResponseDto[]> {
    const shows = await this.searchFeeds("/search/byterm", query);
    return shows.map(({ summary }) => summary);
  }

  /** The shows with exactly this title, whatever its case. */
  searchByTitle(title: string): Promise<ProviderPodcastFeeds[]> {
    return this.searchFeeds("/search/bytitle", title);
  }

  /** As {@link search}, with the address of each show's feeds. */
  searchByTerm(query: string): Promise<ProviderPodcastFeeds[]> {
    return this.searchFeeds("/search/byterm", query);
  }

  private async searchFeeds(
    path: string,
    query: string,
  ): Promise<ProviderPodcastFeeds[]> {
    const { feeds } = await this.get<{ feeds?: PodcastIndexFeed[] }>(path, {
      q: query,
      max: String(MAX_SEARCH_RESULTS),
    });
    const shows = new Map<string, ProviderPodcastFeeds>();

    for (const feed of feeds ?? []) {
      const summary = isLiveShow(feed) ? toSummary(feed) : null;
      if (!summary) continue;

      // The index can hold one show under two feeds.
      const show = shows.get(summary.sourceId) ?? { summary, feedUrls: [] };
      show.feedUrls.push(
        ...[feed.url, feed.originalUrl].filter(
          (url) => typeof url === "string",
        ),
      );
      shows.set(summary.sourceId, show);
    }

    return [...shows.values()];
  }

  /**
   * The feeds trending in a language, best first, by the index's own id: the
   * ranking doesn't give the show's guid ({@link getShowOfFeed} does).
   */
  async trendingFeedIds(lang: string, max: number): Promise<number[]> {
    const { feeds } = await this.get<{ feeds?: PodcastIndexFeed[] }>(
      "/podcasts/trending",
      {
        max: String(max),
        lang: FEED_LANGUAGES[lang] ?? lang,
        // The deck is dealt to every account, minors included.
        notcat: "Sexuality",
      },
    );
    return (feeds ?? []).flatMap((feed) => feed.id ?? []);
  }

  /** The show a feed carries, or null when it is dead or no podcast. */
  async getShowOfFeed(
    feedId: number,
  ): Promise<PodcastSummaryResponseDto | null> {
    const { feed } = await this.get<{ feed?: PodcastIndexFeed | [] }>(
      "/podcasts/byfeedid",
      { id: String(feedId) },
    );
    return feed && !Array.isArray(feed) && isLiveShow(feed)
      ? toSummary(feed)
      : null;
  }

  async getDetails(guid: string): Promise<ProviderPodcastDetails> {
    // An unknown guid answers 200 with an empty list in place of the feed.
    const { feed } = await this.get<{ feed?: PodcastIndexFeed | [] }>(
      "/podcasts/byguid",
      { guid, fulltext: "" },
    );
    const summary = feed && !Array.isArray(feed) ? toSummary(feed) : null;

    if (!summary) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
        undefined,
        `No podcast ${guid}`,
      );
    }

    const show = feed as PodcastIndexFeed;
    return {
      summary,
      externalIds: [{ source: summary.source, externalId: summary.sourceId }],
      overview: toPlainText(show.description),
      genres: Object.values(show.categories ?? {}),
      language: show.language?.trim().toLowerCase() || null,
      siteUrl: toHttpUrl(show.link),
      latestEpisodeAt: show.newestItemPubdate
        ? new Date(show.newestItemPubdate * 1000).toISOString()
        : null,
      serial: show.itunesType?.trim().toLowerCase() === "serial",
    };
  }

  /**
   * When the newest episode of each show came out, {@link MAX_SHOWS_PER_CALL}
   * shows at most. One the index doesn't answer for is absent.
   */
  async newestEpisodeDates(guids: string[]): Promise<Map<string, Date>> {
    const { feeds } = await this.get<{ feeds?: PodcastIndexFeed[] }>(
      "/podcasts/batch/byguid",
      {},
      guids,
    );
    return new Map(
      (feeds ?? []).flatMap(({ podcastGuid, newestItemPubdate }) =>
        podcastGuid && newestItemPubdate
          ? [[podcastGuid, new Date(newestItemPubdate * 1000)] as const]
          : [],
      ),
    );
  }

  /**
   * The show's newest episodes, `since` a date if given. One dated ahead
   * isn't out: a later sync brings it.
   */
  async getEpisodes(
    guid: string,
    { max = MAX_EPISODES, since }: { max?: number; since?: Date } = {},
  ): Promise<ProviderPodcastEpisodes> {
    const { items = [] } = await this.get<{ items?: PodcastIndexEpisode[] }>(
      "/episodes/bypodcastguid",
      {
        guid,
        max: String(max),
        ...(since && { since: String(Math.floor(since.getTime() / 1000)) }),
      },
    );
    const now = new Date();
    const episodes = new Map<string, ProviderPodcastEpisode>();

    for (const item of items) {
      const episode = toEpisode(item);
      // A feed can use one guid twice, which would be one episode to us.
      if (!episode || episode.publishedAt > now || episodes.has(episode.guid))
        continue;
      episodes.set(episode.guid, episode);
    }

    return {
      episodes: [...episodes.values()],
      // Counted before the unusable ones are left out: the index stopped at
      // its limit all the same.
      complete: items.length < max,
    };
  }

  /** `body`: for the calls that read a list, which take it by POST. */
  private get<T>(
    path: string,
    params: Record<string, string>,
    body?: string[],
  ): Promise<T> {
    const url = new URL(`${PODCAST_INDEX_API_URL}${path}`);
    url.search = new URLSearchParams(params).toString();
    return this.client.fetchJson<T>(url, {
      ...(body && { method: "POST", body: JSON.stringify(body) }),
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...podcastIndexAuthHeaders(
          this.config.get<string>("PODCASTINDEX_API_KEY") ?? "",
          this.config.get<string>("PODCASTINDEX_API_SECRET") ?? "",
        ),
      },
    });
  }
}

/** The signature Podcast Index documents (SHA-1, its choice), valid three minutes. */
export function podcastIndexAuthHeaders(
  key: string,
  secret: string,
): Record<string, string> {
  const date = String(Math.floor(Date.now() / 1000));
  return {
    "X-Auth-Key": key,
    "X-Auth-Date": date,
    Authorization: createHash("sha1")
      .update(key + secret + date)
      .digest("hex"),
  };
}

const isLiveShow = (feed: PodcastIndexFeed) =>
  !feed.dead && (!feed.medium || SHOW_MEDIA.has(feed.medium));

function toSummary(feed: PodcastIndexFeed): PodcastSummaryResponseDto | null {
  const title = toLine(feed.title);
  if (!feed.podcastGuid || !title) return null;
  return {
    source: PodcastSource.PODCAST_INDEX,
    sourceId: feed.podcastGuid,
    title,
    author: toLine(feed.author) || toLine(feed.ownerName) || null,
    coverUrl: toHttpUrl(feed.artwork || feed.image),
  };
}

const EPISODE_TYPES: Record<string, PodcastEpisodeType> = {
  trailer: PodcastEpisodeType.TRAILER,
  bonus: PodcastEpisodeType.BONUS,
};

/** A number from a feed: anything can be written there, a date included. */
const toCount = (value: number | null | undefined): number | null =>
  Number.isInteger(value) && value! > 0 && value! <= MAX_INT ? value! : null;

function toEpisode(item: PodcastIndexEpisode): ProviderPodcastEpisode | null {
  const title = toLine(item.title);
  if (!title || !item.datePublished) return null;
  return {
    guid: item.guid?.trim() || String(item.id),
    title,
    type:
      EPISODE_TYPES[item.episodeType?.trim().toLowerCase() ?? ""] ??
      PodcastEpisodeType.FULL,
    publishedAt: new Date(item.datePublished * 1000),
    durationSec: toCount(item.duration),
    season: toCount(item.season),
    number: toCount(item.episode),
    overview: toPlainText(item.description),
    url: toHttpUrl(item.link) ?? toHttpUrl(item.enclosureUrl),
  };
}

/**
 * An address from a feed, which anyone can publish: http(s) only, so a
 * `javascript:` link never reaches a page, and https, the only scheme the
 * web app's CSP lets images load from.
 */
function toHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A feed's title or name: plain text, but often escaped as HTML. */
const toLine = (value: string | null | undefined) =>
  value && decodeHtmlEntities(value).trim();

/** A feed's description, often HTML, as the text the page shows. */
function toPlainText(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = decodeHtmlEntities(
    stripTags(html.replace(/<\/p>/gi, "\n"), { brToNewline: true }),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}
