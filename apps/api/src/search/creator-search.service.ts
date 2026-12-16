import { Domain } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OpenLibraryProvider } from "../books/providers/open-library.provider";
import { sleep } from "../common/async.util";
import { IgdbProvider } from "../games/providers/igdb.provider";
import { TmdbProvider } from "../media/providers/tmdb.provider";
import { MusicArtistService } from "../music/music-artist.service";
import { DomainGateService } from "../users/domain-gate.service";
import {
  rankCreators,
  type CreatorMatches,
  type CreatorSearchScope,
} from "./creator-search-ranking";
import type { CreatorSearchResultResponseDto } from "./dto/creator-search-response.dto";
import { foldForSearch } from "./work-search-ranking";

/** How long a catalogue gets before the search answers without it. */
const SOURCE_TIMEOUT_MS = 2_500;
/**
 * The same query asked again within this delay is answered from memory:
 * IGDB queues every call of the instance.
 */
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 500;

/**
 * People, studios and franchises whose name matches, from the catalogues of
 * the viewer's enabled domains: TMDB for video, IGDB for games, Open Library
 * for books, MusicBrainz for music.
 */
@Injectable()
export class CreatorSearchService {
  private readonly cache = new Map<
    string,
    { at: number; value: Promise<unknown> }
  >();

  constructor(
    private readonly tmdb: TmdbProvider,
    private readonly igdb: IgdbProvider,
    private readonly openLibrary: OpenLibraryProvider,
    private readonly domainGate: DomainGateService,
    private readonly musicArtists: MusicArtistService,
  ) {}

  async search(
    userId: string,
    query: string,
    options: { scope: CreatorSearchScope; lang?: string },
  ): Promise<CreatorSearchResultResponseDto> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    const on = (domain: Domain) => enabled.includes(domain);
    const people = options.scope === "people";
    const text = query.trim();
    const ask = <T>(
      name: string,
      when: boolean,
      fetch: () => Promise<T>,
    ): Promise<T | null> =>
      when
        ? this.cached(
            `${name}|${options.lang ?? ""}|${foldForSearch(text)}`,
            fetch,
          )
        : Promise.resolve(null);

    const [tmdbPeople, studios, authors, gameCompanies, franchises, artists] =
      await Promise.all([
        ask("tmdb-people", on(Domain.MEDIA), () =>
          this.tmdb.searchPeople(text, options.lang),
        ),
        ask("tmdb-studios", on(Domain.MEDIA) && !people, () =>
          this.tmdb.searchCompanies(text),
        ),
        ask("ol-authors", on(Domain.BOOKS), () =>
          this.openLibrary.searchAuthors(text),
        ),
        ask("igdb-companies", on(Domain.GAMES) && !people, () =>
          this.igdb.searchCompanies(text),
        ),
        ask("igdb-franchises", on(Domain.GAMES) && !people, () =>
          this.igdb.searchFranchises(text),
        ),
        ask("mb-artists", on(Domain.MUSIC), () =>
          this.musicArtists.searchArtists(text),
        ),
      ]);
    const matches: CreatorMatches = {
      people: tmdbPeople,
      studios,
      authors,
      gameCompanies,
      franchises,
      artists,
    };

    return { items: rankCreators(text, matches, options.scope) };
  }

  /** One catalogue's answer, or null when it failed or took too long. */
  private async cached<T>(
    key: string,
    fetch: () => Promise<T>,
  ): Promise<T | null> {
    const now = Date.now();
    let entry = this.cache.get(key);

    if (!entry || now - entry.at > CACHE_TTL_MS) {
      const value = fetch();
      entry = { at: now, value };
      this.cache.delete(key);
      this.cache.set(key, entry);
      // A failed answer isn't kept: the next search asks again.
      value.catch(() => this.cache.delete(key));

      if (this.cache.size > CACHE_MAX) {
        const oldest = this.cache.keys().next().value as string;
        this.cache.delete(oldest);
      }
    }

    return Promise.race([
      entry.value as Promise<T>,
      sleep(SOURCE_TIMEOUT_MS).then(() => null),
    ]).catch(() => null);
  }
}
