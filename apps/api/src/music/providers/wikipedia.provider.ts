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
 * The introduction of an album's Wikipedia article, reached through its
 * Wikidata item: MusicBrainz has no description of its own. The text is
 * CC BY-SA, so whoever shows it credits the article.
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
}
