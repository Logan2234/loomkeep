import type {
  CreatorWorkDto,
  PersonPageDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import PersonPage from "./+page.svelte";

const route = vi.hoisted(() => ({
  params: { source: "tmdb", id: "137427" },
}));
vi.mock("$app/state", () => ({
  page: {
    get params() {
      return route.params;
    },
    url: new URL("http://localhost/app/people/tmdb/137427"),
  },
}));
afterEach(() => {
  route.params = { source: "tmdb", id: "137427" };
});
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const work = (
  sourceId: string,
  title: string,
  extra: Partial<CreatorWorkDto> = {},
): CreatorWorkDto => ({
  domain: "MEDIA",
  type: "MOVIE",
  sourceId,
  title,
  year: 2021,
  releaseDate: "2021-09-15",
  coverUrl: null,
  isAdult: false,
  jobs: ["Director"],
  character: null,
  episodeCount: null,
  genreIds: [],
  upcoming: false,
  kind: "WORK",
  editionCount: null,
  series: null,
  versionKind: null,
  status: null,
  ...extra,
});

const villeneuve: PersonPageDto = {
  source: "tmdb",
  id: "137427",
  name: "Denis Villeneuve",
  photoUrl: null,
  photoCredit: null,
  description: "Cinéaste québécois.",
  descriptionSource: null,
  isGroup: false,
  birthday: "1967-10-03",
  deathday: null,
  placeOfBirth: "Bécancour, Québec, Canada",
  knownFor: "DIRECTING",
  alsoKnownAs: [],
  imdbId: "nm0898288",
  wikidataId: null,
  homepage: null,
  rareCount: 0,
  groups: [
    {
      key: "DIRECTING",
      works: [
        work("438631", "Dune", { status: "COMPLETED" }),
        work("1170608", "Dune : Le Messie", {
          year: null,
          releaseDate: null,
          upcoming: true,
        }),
        work("99343", "Next Floor", { year: 2008, kind: "SHORT" }),
      ],
    },
    {
      key: "ACTING",
      works: [
        work("12", "Zigrail", {
          year: 1995,
          jobs: [],
          character: "Denis",
        }),
        work("13", "Les Bougon", {
          type: "SERIES",
          year: 2004,
          jobs: [],
          character: "Client",
          episodeCount: 1,
        }),
        work("11", "Making of Dune", {
          jobs: [],
          character: "Self",
          kind: "DOCUMENTARY",
        }),
        work("99", "Talk Show", {
          type: "SERIES",
          jobs: [],
          character: "Self - Guest",
          episodeCount: 2,
          kind: "TV_APPEARANCE",
        }),
      ],
    },
  ],
};

function servePerson(person: PersonPageDto) {
  server.use(
    http.get(apiUrl("/creators/tmdb/person/137427"), () =>
      HttpResponse.json(person),
    ),
  );
}

describe("Person page", () => {
  it("shows who they are and the group they're best known for first", async () => {
    servePerson(villeneuve);

    renderWithQuery(PersonPage, {});

    expect(
      await screen.findByRole("heading", { name: "Denis Villeneuve" }),
    ).toBeTruthy();

    const tab = screen.getByRole("tab", { selected: true });
    expect(tab.textContent).toContain(m.creator_group_directing());
    // Newest first: the announcement leads, the tracked film carries its status.
    const links = screen.getAllByRole("link", { name: /^Dune/ });
    expect(links.map((l) => l.textContent?.trim())).toEqual([
      "Dune : Le Messie",
      "Dune",
    ]);
    expect(links[1].getAttribute("href")).toBe("/app/media/movie/438631");
  });

  it("lists shorts under the works, and appearances apart from the tabs", async () => {
    servePerson(villeneuve);
    const user = userEvent.setup();
    renderWithQuery(PersonPage, {});

    expect(
      await screen.findByRole("heading", {
        name: new RegExp(m.creator_shorts()),
      }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Next Floor" })).toBeTruthy();

    const actingTab = screen.getByRole("tab", {
      name: new RegExp(m.creator_group_acting()),
    });
    // Two roles: the appearances aren't counted.
    expect(actingTab.textContent).toContain("2");
    const mentions = screen.getByRole("heading", {
      name: new RegExp(m.creator_mentions()),
    }).parentElement!.parentElement!;
    expect(within(mentions).getByText("Talk Show")).toBeTruthy();
    expect(within(mentions).getByText("Making of Dune")).toBeTruthy();

    await user.click(
      within(mentions).getByRole("button", {
        name: m.creator_kind_tv_appearance(),
      }),
    );

    expect(within(mentions).queryByText("Making of Dune")).toBeNull();
    expect(within(mentions).getByText("Talk Show")).toBeTruthy();
  });

  it("filters a tab's works by type", async () => {
    servePerson(villeneuve);
    const user = userEvent.setup();
    renderWithQuery(PersonPage, {});

    await user.click(
      await screen.findByRole("tab", {
        name: new RegExp(m.creator_group_acting()),
      }),
    );
    expect(await screen.findByText("Denis")).toBeTruthy();

    const types = screen.getByRole("group", { name: m.creator_work_type() });
    await user.click(
      within(types).getByRole("button", { name: m.media_series_plural() }),
    );

    expect(screen.queryByRole("link", { name: "Zigrail" })).toBeNull();
    expect(screen.getByRole("link", { name: "Les Bougon" })).toBeTruthy();
  });

  it("narrows to the works in the viewer's library", async () => {
    servePerson(villeneuve);
    const user = userEvent.setup();
    renderWithQuery(PersonPage, {});

    await user.click(
      await screen.findByRole("button", { name: m.creator_in_library() }),
    );

    expect(screen.getByRole("link", { name: "Dune" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Dune : Le Messie" })).toBeNull();
  });

  it("unfolds the appearances past the first six", async () => {
    const talkShows = Array.from({ length: 8 }, (_, i) =>
      work(String(500 + i), `Talk Show ${i + 1}`, {
        type: "SERIES",
        jobs: [],
        character: "Self",
        releaseDate: `20${10 + i}-01-01`,
        kind: "TV_APPEARANCE",
      }),
    );
    servePerson({
      ...villeneuve,
      groups: [villeneuve.groups[0], { key: "ACTING", works: talkShows }],
    });
    const user = userEvent.setup();
    renderWithQuery(PersonPage, {});

    const more = await screen.findByRole("button", {
      name: m.creator_mentions_all({ count: 8 }),
    });
    expect(screen.queryByText("Talk Show 1")).toBeNull();

    await user.click(more);

    expect(screen.getByText("Talk Show 1")).toBeTruthy();
  });

  it("shows an author's series whole and in reading order, then their best-known books", async () => {
    route.params = { source: "openlibrary", id: "OL25712A" };
    const book = (
      sourceId: string,
      title: string,
      editionCount: number,
      extra: Partial<CreatorWorkDto> = {},
    ) =>
      work(sourceId, title, {
        domain: "BOOKS",
        type: null,
        jobs: [],
        releaseDate: null,
        editionCount,
        ...extra,
      });
    const discworld = (position: number) => ({
      key: "OL339711L",
      name: "Discworld",
      position,
    });
    server.use(
      http.get(apiUrl("/creators/openlibrary/person/OL25712A"), () =>
        HttpResponse.json({
          ...villeneuve,
          source: "openlibrary",
          id: "OL25712A",
          name: "Terry Pratchett",
          birthday: "1948",
          placeOfBirth: null,
          knownFor: "WRITING",
          rareCount: 132,
          groups: [
            {
              key: "WRITING",
              works: [
                book("OL1W", "Mortimer", 61, { series: discworld(4) }),
                ...[5, 6, 7, 8, 9, 10, 11, 12].map((position) =>
                  book(`OL${position}0W`, `Discworld ${position}`, 10, {
                    series: discworld(position),
                  }),
                ),
                book("OL2W", "La huitième couleur", 93, {
                  series: discworld(1),
                  status: "READ",
                }),
                book("OL3W", "Strate-à-gemmes", 21),
                book("OL4W", "De bons présages", 73),
                book("OL5W", "Legends", 4, { kind: "ANTHOLOGY" }),
              ],
            },
          ],
        } satisfies PersonPageDto),
      ),
    );
    renderWithQuery(PersonPage, {});

    const series = await screen.findByRole("heading", { name: /Discworld/ });
    expect(
      within(series.closest("section")!)
        .getAllByRole("link")
        .map((link) => link.textContent?.trim()),
    ).toEqual([
      "La huitième couleur",
      "Mortimer",
      ...[5, 6, 7, 8, 9, 10, 11, 12].map((position) => `Discworld ${position}`),
    ]);
    // A long series shows whole, with no fold to open.
    expect(
      within(series.closest("section")!).queryByRole("button", {
        name: m.creator_mentions_all({ count: 10 }),
      }),
    ).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();

    const others = screen.getByRole("heading", {
      name: new RegExp(m.creator_other_works()),
    });
    const after = others.closest("section")!;
    expect(
      within(after as HTMLElement)
        .getAllByRole("link")
        .map((link) => link.textContent?.trim()),
    ).toEqual(["De bons présages", "Strate-à-gemmes"]);
    expect(
      screen
        .getByRole("link", { name: "De bons présages" })
        .getAttribute("href"),
    ).toBe("/app/books/OL4W");

    expect(
      screen.getByRole("heading", {
        name: new RegExp(m.creator_collections()),
      }),
    ).toBeTruthy();
    expect(screen.getByText(m.creator_rare_count({ count: 132 }))).toBeTruthy();
    // A bare year, beside the portrait and in the details.
    expect(screen.getAllByText("1948")).toHaveLength(2);
  });
});

describe("an artist's page (MUS-31)", () => {
  it("presents a band with its formation, its credited photo and Wikipedia introduction, and albums by kind", async () => {
    route.params = {
      source: "musicbrainz",
      id: "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
    };
    const album = (sourceId: string, title: string) =>
      work(sourceId, title, {
        domain: "MUSIC",
        type: null,
        jobs: [],
        coverUrl: `https://coverartarchive.org/release-group/${sourceId}/front-250`,
      });
    server.use(
      http.get(apiUrl("/creators/musicbrainz/person/:id"), () =>
        HttpResponse.json({
          ...villeneuve,
          source: "musicbrainz",
          id: "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
          name: "Daft Punk",
          photoUrl: "https://upload.wikimedia.org/daft-punk.jpg",
          photoCredit: {
            author: "Sony Music",
            license: "CC BY 4.0",
            licenseUrl: "https://creativecommons.org/licenses/by/4.0",
            pageUrl: "https://commons.wikimedia.org/wiki/File:Daft_Punk.jpg",
          },
          description: "Daft Punk est un groupe français.",
          descriptionSource: {
            url: "https://fr.wikipedia.org/wiki/Daft_Punk",
            lang: "fr",
          },
          isGroup: true,
          birthday: "1993",
          deathday: "2021-02-22",
          placeOfBirth: null,
          imdbId: null,
          knownFor: "ALBUMS",
          groups: [
            {
              key: "ALBUMS",
              works: [
                album("discovery", "Discovery"),
                album("homework", "Homework"),
              ],
            },
            { key: "SINGLES", works: [album("omt", "One More Time")] },
          ],
        } satisfies PersonPageDto),
      ),
    );

    renderWithQuery(PersonPage, {});

    expect(await screen.findAllByText(m.creator_band())).not.toHaveLength(0);
    expect(screen.getByText(m.creator_formed())).toBeTruthy();
    expect(
      screen
        .getByRole("link", {
          name: new RegExp(m.creator_photo_by({ author: "Sony Music" })),
        })
        .getAttribute("href"),
    ).toBe("https://commons.wikimedia.org/wiki/File:Daft_Punk.jpg");
    expect(
      screen
        .getAllByRole("link", {
          name: new RegExp(m.music_wikipedia_article()),
        })[0]
        .getAttribute("href"),
    ).toBe("https://fr.wikipedia.org/wiki/Daft_Punk");
    expect(
      screen.getByRole("tab", { name: new RegExp(m.common_albums()) }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Discovery/ }).getAttribute("href"),
    ).toBe("/app/music/discovery");
  });
});

describe("a person's page, tracked", () => {
  it("counts what was seen of the open tab, and says each work's status", async () => {
    servePerson(villeneuve);
    renderWithQuery(PersonPage, {});

    expect(
      await screen.findByText(m.media_saga_progress_one({ seen: 1, total: 1 })),
    ).toBeTruthy();
    expect(screen.getByText(m.work_seen_once())).toBeTruthy();
    expect(screen.queryByText("Director")).toBeNull();

    await userEvent.click(
      screen.getByRole("tab", { name: new RegExp(m.creator_group_acting()) }),
    );
    // Nothing seen there: no bar.
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("Denis")).toBeTruthy();
  });

  it("adds a work to the library from its cover", async () => {
    servePerson(villeneuve);
    const added = vi.fn();
    server.use(
      http.put(apiUrl("/media"), async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({ mediaItem: { id: "m" } });
      }),
    );
    renderWithQuery(PersonPage, {});

    await userEvent.click(
      await screen.findByRole("button", {
        name: m.chat_work_add({ title: "Next Floor" }),
      }),
    );
    await waitFor(() =>
      expect(added).toHaveBeenCalledWith({
        source: "TMDB",
        sourceId: "99343",
        type: "MOVIE",
        status: "PLANNED",
      }),
    );
    expect(
      screen.queryByRole("button", {
        name: m.chat_work_add({ title: "Dune" }),
      }),
    ).toBeNull();
  });
});

describe("Author page", () => {
  const author: PersonPageDto = {
    ...villeneuve,
    source: "openlibrary",
    id: "OL23919A",
    name: "J. K. Rowling",
    knownFor: "WRITING",
    groups: [],
  };
  const book = work("OL82563W", "Harry Potter à l'école des sorciers", {
    domain: "BOOKS",
    type: null,
    jobs: [],
    editionCount: 400,
  });

  function serveAuthor(works: () => Promise<Response>) {
    route.params = { source: "openlibrary", id: "OL23919A" };
    server.use(
      http.get(apiUrl("/creators/openlibrary/person/OL23919A/profile"), () =>
        HttpResponse.json(author),
      ),
      http.get(apiUrl("/creators/openlibrary/person/OL23919A"), works),
    );
  }

  it("shows who the author is while their books are still coming", async () => {
    let release = () => {};

    const held = new Promise<void>((resolve) => (release = resolve));
    serveAuthor(async () => {
      await held;
      return HttpResponse.json({
        ...author,
        groups: [{ key: "WRITING", works: [book] }],
      });
    });
    renderWithQuery(PersonPage, {});

    expect(
      await screen.findByRole("heading", { name: "J. K. Rowling" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      m.common_loading(),
    );
    expect(screen.queryByText(m.creator_no_works())).toBeNull();

    release();

    expect(await screen.findAllByText(book.title)).not.toHaveLength(0);
  });

  it("keeps the author shown when their books can't be read", async () => {
    serveAuthor(async () =>
      HttpResponse.json(
        { code: ErrorCode.CatalogProviderUnavailable },
        { status: 502 },
      ),
    );
    renderWithQuery(PersonPage, {});

    expect(
      await screen.findByRole("heading", { name: "J. K. Rowling" }),
    ).toBeTruthy();
    expect(
      await screen.findByText(m.apierr_catalog_provider_unavailable()),
    ).toBeTruthy();
  });
});
