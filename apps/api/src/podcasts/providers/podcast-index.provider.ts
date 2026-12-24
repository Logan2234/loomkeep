import { ErrorCode } from "@loomkeep/shared/catalog";
import { PodcastSource } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import { AppException } from "../../common/app.exception";
import { stripTags } from "../../common/text.util";
import {
  type ProviderHttpClient,
  ProviderHttpService,
} from "../../quota/provider-http.service";
import type { PodcastSummaryResponseDto } from "../dto/podcast-summary-response.dto";
import type { ProviderPodcastDetails } from "./podcast-provider.types";

export const PODCAST_INDEX_API_URL = "https://api.podcastindex.org/api/1.0";

const MAX_SEARCH_RESULTS = 40;

/**
 * The `podcast:medium` values that are shows. The index also lists music
 * albums, audiobooks, newsletters… A feed naming none is a podcast.
 */
const SHOW_MEDIA = new Set(["podcast", "video"]);

/** A feed as Podcast Index sends it: only what is read here. */
interface PodcastIndexFeed {
  podcastGuid?: string | null;
  title?: string | null;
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
}

/**
 * Podcasts, from the Podcast Index API. Free, with a key and secret per
 * instance (PODCASTINDEX_API_KEY, PODCASTINDEX_API_SECRET). Its terms allow
 * storing what it returns, but not proxying it nor crawling it: only a
 * member's search and the shows members track are asked for.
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
    const { feeds } = await this.get<{ feeds?: PodcastIndexFeed[] }>(
      "/search/byterm",
      { q: query, max: String(MAX_SEARCH_RESULTS) },
    );
    const shows = new Map<string, PodcastSummaryResponseDto>();

    for (const feed of feeds ?? []) {
      if (feed.dead || (feed.medium && !SHOW_MEDIA.has(feed.medium))) continue;
      const summary = toSummary(feed);

      // The index can hold one show under two feeds.
      if (summary && !shows.has(summary.sourceId)) {
        shows.set(summary.sourceId, summary);
      }
    }

    return [...shows.values()];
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
    };
  }

  private get<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`${PODCAST_INDEX_API_URL}${path}`);
    url.search = new URLSearchParams(params).toString();
    return this.client.fetchJson<T>(url, {
      headers: podcastIndexAuthHeaders(
        this.config.get<string>("PODCASTINDEX_API_KEY") ?? "",
        this.config.get<string>("PODCASTINDEX_API_SECRET") ?? "",
      ),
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

function toSummary(feed: PodcastIndexFeed): PodcastSummaryResponseDto | null {
  const title = feed.title?.trim();
  if (!feed.podcastGuid || !title) return null;
  return {
    source: PodcastSource.PODCAST_INDEX,
    sourceId: feed.podcastGuid,
    title,
    author: feed.author?.trim() || feed.ownerName?.trim() || null,
    coverUrl: toHttpUrl(feed.artwork || feed.image),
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

const HTML_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&rsquo;": "’",
  "&amp;": "&",
};

/** A feed's description, often HTML, as the text the page shows. */
function toPlainText(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = stripTags(html.replace(/<\/p>/gi, "\n"), { brToNewline: true })
    .replace(
      /&(?:nbsp|lt|gt|quot|#39|apos|rsquo|amp);/g,
      (e) => HTML_ENTITIES[e],
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}
