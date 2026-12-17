import { Injectable } from "@nestjs/common";
import {
  ProviderHttpService,
  type ProviderHttpClient,
} from "../../quota/provider-http.service";

const WIKIDATA_API_URL = "https://www.wikidata.org/w/api.php";
const FALLBACK_LANG = "en";

interface WikidataSitelinks {
  entities?: Record<string, { sitelinks?: Record<string, { title: string }> }>;
}

type WikidataClaimValue = { id?: string } | string;

interface WikidataClaims {
  entities?: Record<
    string,
    {
      claims?: Record<
        string,
        { mainsnak?: { datavalue?: { value?: WikidataClaimValue } } }[]
      >;
    }
  >;
}

interface CommonsImageInfo {
  query?: {
    pages?: {
      imageinfo?: {
        thumburl?: string;
        descriptionurl?: string;
        extmetadata?: Record<string, { value?: string } | undefined>;
      }[];
    }[];
  };
}

/** A Commons picture, with what its licence asks to show next to it. */
export interface CommonsImage {
  url: string;
  pageUrl: string;
  author: string | null;
  license: string;
  licenseUrl: string | null;
}

interface WikidataLabels {
  entities?: Record<string, { labels?: Record<string, { value: string }> }>;
}

// Wikidata's "genre" and "image" properties.
const GENRE_PROPERTY = "P136";
const IMAGE_PROPERTY = "P18";
const COMMONS_API_URL = "https://commons.wikimedia.org/w/api.php";
const IMAGE_WIDTH = 400;

interface WikipediaPageSummary {
  type?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

/** An article's introduction, its address and its language. */
export interface WikipediaSummary {
  text: string;
  url: string;
  lang: string;
}

/**
 * What an album's Wikidata item leads to: the introduction of its Wikipedia
 * article, which MusicBrainz has no equivalent of (CC BY-SA, so whoever shows
 * it credits the article), and its genres (CC0), MusicBrainz's own being
 * under a non-commercial licence.
 */
@Injectable()
export class WikipediaProvider {
  private readonly client: ProviderHttpClient;

  constructor(http: ProviderHttpService) {
    this.client = http.client({
      provider: "wikipedia",
      sourceLabel: "Wikipedia",
      identify: true,
    });
  }

  /** In `lang`, else in English; null without an article to show. */
  async summary(
    wikidataId: string,
    lang: string,
  ): Promise<WikipediaSummary | null> {
    const langs = [...new Set([lang, FALLBACK_LANG])];
    const params = new URLSearchParams({
      action: "wbgetentities",
      ids: wikidataId,
      props: "sitelinks",
      sitefilter: langs.map((l) => `${l}wiki`).join("|"),
      format: "json",
    });
    const data = await this.client.fetchJson<WikidataSitelinks>(
      `${WIKIDATA_API_URL}?${params}`,
      {},
    );
    const sitelinks = data.entities?.[wikidataId]?.sitelinks ?? {};
    const articleLang = langs.find((l) => sitelinks[`${l}wiki`]);
    if (!articleLang) return null;

    const title = sitelinks[`${articleLang}wiki`].title;
    const page = await this.client.fetchJson<WikipediaPageSummary>(
      `https://${articleLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
      {},
    );
    const url = page.content_urls?.desktop?.page;
    if (page.type !== "standard" || !page.extract || !url) return null;

    return { text: page.extract, url, lang: articleLang };
  }

  /** In English, the language every album's genres are stored in. */
  async genres(wikidataId: string): Promise<string[]> {
    const ids = (await this.claimValues(wikidataId, GENRE_PROPERTY)).flatMap(
      (value) => (typeof value === "object" && value.id ? [value.id] : []),
    );
    if (ids.length === 0) return [];

    const labels = await this.client.fetchJson<WikidataLabels>(
      `${WIKIDATA_API_URL}?${new URLSearchParams({
        action: "wbgetentities",
        ids: ids.join("|"),
        props: "labels",
        languages: FALLBACK_LANG,
        format: "json",
      })}`,
      {},
    );
    return ids.flatMap(
      (id) => labels.entities?.[id]?.labels?.[FALLBACK_LANG]?.value ?? [],
    );
  }

  /** The item's picture on Wikimedia Commons; null when it has none. */
  async image(wikidataId: string): Promise<CommonsImage | null> {
    const [file] = (await this.claimValues(wikidataId, IMAGE_PROPERTY)).filter(
      (value): value is string => typeof value === "string",
    );
    if (!file) return null;

    const data = await this.client.fetchJson<CommonsImageInfo>(
      `${COMMONS_API_URL}?${new URLSearchParams({
        action: "query",
        titles: `File:${file}`,
        prop: "imageinfo",
        iiprop: "url|extmetadata",
        iiurlwidth: String(IMAGE_WIDTH),
        iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl",
        format: "json",
        formatversion: "2",
      })}`,
      {},
    );
    const info = data.query?.pages?.[0]?.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = meta.LicenseShortName?.value;
    if (!info?.thumburl || !info.descriptionurl || !license) return null;

    return {
      url: info.thumburl,
      pageUrl: info.descriptionurl,
      // Commons gives the author as HTML, often a link to their user page.
      author: textOf(meta.Artist?.value),
      license,
      licenseUrl: meta.LicenseUrl?.value ?? null,
    };
  }

  private async claimValues(
    wikidataId: string,
    property: string,
  ): Promise<WikidataClaimValue[]> {
    const claims = await this.client.fetchJson<WikidataClaims>(
      `${WIKIDATA_API_URL}?${new URLSearchParams({
        action: "wbgetentities",
        ids: wikidataId,
        props: "claims",
        format: "json",
      })}`,
      {},
    );
    return (claims.entities?.[wikidataId]?.claims?.[property] ?? []).flatMap(
      (claim) => claim.mainsnak?.datavalue?.value ?? [],
    );
  }
}

/**
 * The words of an HTML fragment: what follows each tag's closing bracket. No
 * `<` survives, even from a tag cut short, which a tag-stripping pattern can't
 * promise.
 */
function textOf(html: string | undefined): string | null {
  const text = html
    ?.split("<")
    .map((part, i) => (i === 0 ? part : part.slice(part.indexOf(">") + 1)))
    .join("")
    .replace(/>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text || null;
}
