import { m } from "#lib/paraglide/messages.js";
import { Domain } from "@loomkeep/shared/enums";

/** What the empty field suggests looking for in a domain, the first on "All". */
export function searchExamples(domain: Domain): string[] {
  switch (domain) {
    case Domain.MEDIA:
      return [
        m.search_example_film(),
        m.search_example_series(),
        m.search_example_anime(),
        m.search_example_person(),
      ];
    case Domain.GAMES:
      return [
        m.search_domain_games(),
        m.search_example_studio(),
        m.search_example_franchise(),
      ];
    case Domain.BOOKS:
      return [m.search_domain_books(), m.search_example_isbn()];
    case Domain.MUSIC:
      return [m.search_domain_music(), m.search_example_band()];
    case Domain.PODCASTS:
      return [m.search_domain_podcasts()];
    default:
      return [];
  }
}
