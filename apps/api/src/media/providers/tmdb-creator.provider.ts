import { ErrorCode, regionalLocale } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { StudioKind, StudioWorkOrder } from "@loomkeep/shared/contracts";
import { MediaType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../common/app.exception";
import { utcDateKey } from "../../common/date.util";
import type {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../../work/dto/person-page-response.dto";
import type { StudioPageResponseDto } from "../../work/dto/studio-page-response.dto";
import {
  toCompanyMatch,
  toPersonMatch,
  toPersonPage,
  toStudioPage,
  toStudioWork,
  type TmdbCompanyMatch,
  type TmdbCompanySearchResult,
  type TmdbPersonDetails,
  type TmdbPersonMatch,
  type TmdbPersonSearchResult,
  type TmdbStudio,
} from "./tmdb-creator.mapper";
import {
  type TmdbDiscoverPage,
  type TmdbMovieResult,
  type TmdbTvResult,
} from "./tmdb.mapper";
import { TmdbProvider, assertTmdbId } from "./tmdb.provider";

// Discover's "popularity" follows this week's trend: an A24 page would open
// on its latest releases. The vote count reads as how known a title is.
const STUDIO_SORT: Record<StudioWorkOrder, Record<"movie" | "tv", string>> = {
  known: { movie: "vote_count.desc", tv: "vote_count.desc" },
  newest: { movie: "primary_release_date.desc", tv: "first_air_date.desc" },
  oldest: { movie: "primary_release_date.asc", tv: "first_air_date.asc" },
};

// Discover serves no page past 500.
const DISCOVER_MAX_PAGE = 500;

const STUDIO_KNOWN_FOR = 4;

// The Academy's definition of a short film.
const SHORT_FILM_MAX_MINUTES = 40;

// 20 films a page: past 100 shorts the rest stay listed as works.
const SHORT_FILM_MAX_PAGES = 5;

/**
 * People, studios and networks on TMDB, through TmdbProvider's own client: one
 * throttle for both.
 */
@Injectable()
export class TmdbCreatorProvider {
  constructor(private readonly tmdb: TmdbProvider) {}

  /** People whose name matches, in TMDB's order; adult performers left out. */
  async searchPeople(query: string, lang?: string): Promise<TmdbPersonMatch[]> {
    const data = await this.tmdb.get<{ results: TmdbPersonSearchResult[] }>(
      "/search/person",
      { query, include_adult: "false", language: regionalLocale(lang) },
    );
    return data.results.map(toPersonMatch);
  }

  /**
   * Production companies whose name matches. TMDB doesn't rank them by how
   * known they are: "warner" lists "ware\ner" before Warner Bros.
   */
  async searchCompanies(query: string): Promise<TmdbCompanyMatch[]> {
    const data = await this.tmdb.get<{ results: TmdbCompanySearchResult[] }>(
      "/search/company",
      { query },
    );
    return data.results.map(toCompanyMatch);
  }

  /**
   * A person's page: identity and every film and series credit, titles and
   * biography in `lang`. TMDB doesn't fall back to English for a missing
   * translated biography, so a second, lighter call fetches it then.
   */
  async getPersonPage(
    id: string,
    lang?: string,
  ): Promise<PersonPageResponseDto> {
    // The id comes straight from the page's URL: anything but digits could
    // reach another TMDB endpoint with our token.
    if (!/^\d+$/.test(id)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogPersonNotFound,
        undefined,
        `Not a TMDB person id: ${id}`,
      );
    }

    const language = regionalLocale(lang);
    const [person, shortFilmIds] = await Promise.all([
      this.tmdb.get<TmdbPersonDetails>(`/person/${id}`, {
        append_to_response: "combined_credits,external_ids",
        language,
      }),
      this.shortFilmIds(id),
    ]);

    if (!person.biography?.trim() && !language.startsWith("en")) {
      const english = await this.tmdb
        .get<TmdbPersonDetails>(`/person/${id}`, {
          language: "en-US",
        })
        .catch(() => null);
      person.biography = english?.biography ?? null;
    }

    return toPersonPage(person, utcDateKey(new Date()), shortFilmIds);
  }

  /**
   * The person's films of 40 minutes or less. Their credits carry no
   * runtime, and Discover filters on it across all their films at once,
   * where reading each film would cost one call per credit.
   */
  private async shortFilmIds(personId: string): Promise<Set<string>> {
    type Page = { results: { id: number }[]; total_pages: number };
    const page = (n: number) =>
      this.tmdb.get<Page>("/discover/movie", {
        with_people: personId,
        "with_runtime.gte": "1",
        "with_runtime.lte": String(SHORT_FILM_MAX_MINUTES),
        include_adult: "true",
        page: String(n),
      });

    const first = await page(1);
    const lastPage = Math.min(first.total_pages, SHORT_FILM_MAX_PAGES);
    const rest = await Promise.all(
      Array.from({ length: lastPage - 1 }, (_, i) => page(i + 2)),
    );
    return new Set(
      [first, ...rest].flatMap((p) => p.results.map((m) => String(m.id))),
    );
  }

  /** A production company's or a network's identity, with how many titles each type has. */
  async getStudioPage(
    kind: StudioKind,
    id: string,
    lang?: string,
  ): Promise<StudioPageResponseDto> {
    assertTmdbId(id);
    const language = regionalLocale(lang);
    const [studio, movies, series] = await Promise.all([
      this.tmdb.get<TmdbStudio>(
        `/${kind === StudioKind.COMPANY ? "company" : "network"}/${id}`,
        {},
      ),
      kind === StudioKind.COMPANY
        ? this.discoverStudio(kind, id, MediaType.MOVIE, "known", 1, language)
        : null,
      this.discoverStudio(kind, id, MediaType.SERIES, "known", 1, language),
    ]);
    const today = utcDateKey(new Date());
    const main =
      (movies?.total_results ?? 0) >= series.total_results
        ? { page: movies, type: MediaType.MOVIE }
        : { page: series, type: MediaType.SERIES };

    return toStudioPage(
      kind,
      studio,
      {
        movies: movies?.total_results ?? 0,
        series: series.total_results,
      },
      (main.page?.results ?? [])
        .slice(0, STUDIO_KNOWN_FOR)
        .map((r) => toStudioWork(r, main.type, today)),
    );
  }

  /** One page of a studio's films or series, 20 at a time as Discover serves them. */
  async getStudioWorks(
    kind: StudioKind,
    id: string,
    type: MediaType,
    order: StudioWorkOrder,
    page: number,
    lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    assertTmdbId(id);

    // A network airs series only.
    if (kind === StudioKind.NETWORK && type === MediaType.MOVIE) {
      return { items: [], hasMore: false, total: 0 };
    }

    const data = await this.discoverStudio(
      kind,
      id,
      type,
      order,
      Math.min(page, DISCOVER_MAX_PAGE),
      regionalLocale(lang),
    );
    const today = utcDateKey(new Date());
    return {
      items: data.results.map((r) => toStudioWork(r, type, today)),
      hasMore: data.page < Math.min(data.total_pages, DISCOVER_MAX_PAGE),
      total: data.total_results,
    };
  }

  private discoverStudio(
    kind: StudioKind,
    id: string,
    type: MediaType,
    order: StudioWorkOrder,
    page: number,
    language: string,
  ) {
    const media = type === MediaType.MOVIE ? "movie" : "tv";
    return this.tmdb.get<TmdbDiscoverPage<TmdbMovieResult & TmdbTvResult>>(
      `/discover/${media}`,
      {
        [kind === StudioKind.COMPANY ? "with_companies" : "with_networks"]: id,
        sort_by: STUDIO_SORT[order][media],
        include_adult: "false",
        page: String(page),
        language,
      },
    );
  }
}
