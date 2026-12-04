// Rebuilds catalog-snapshot.json from the real providers. Needs TMDB_API_TOKEN
// and the TWITCH_CLIENT_* pair; the seed itself needs neither.
// Usage, from apps/api:
//   node prisma/seed-data/fetch-catalog.mjs ../../.env prisma/seed-data/catalog-snapshot.json
//   pnpm exec prettier --write prisma/seed-data/catalog-snapshot.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const [envFile, out] = process.argv.slice(2);
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .map((l) => /^([A-Z_]+)=(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "seed-catalog-script/1.0 (https://example.com)";

async function json(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        ...init.headers,
      },
    });
    if (res.ok) return res.json();
    if (attempt === 8) throw new Error(`${res.status} ${url.split("?")[0]}`);
    await sleep(3000 * attempt);
  }
}

const tmdb = (path, params = {}) =>
  json(
    `https://api.themoviedb.org/3${path}?${new URLSearchParams({ language: "fr-FR", ...params })}`,
    { headers: { Authorization: `Bearer ${env.TMDB_API_TOKEN}` } },
  );
const img = (path, size = "w500") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
const date = (d) => d || null;

const MOVIES = [
  ["inception", "Inception", 2010],
  ["interstellar", "Interstellar", 2014],
  ["parasite", "Parasite", 2019],
  ["spiritedAway", "Spirited Away", 2001],
  ["amelie", "Amélie", 2001],
  ["madMax", "Mad Max: Fury Road", 2015],
  ["dune1", "Dune", 2021],
  ["dune2", "Dune: Part Two", 2024],
  ["darkKnight", "The Dark Knight", 2008],
  ["batmanBegins", "Batman Begins", 2005],
  ["spiderVerse", "Spider-Man: Into the Spider-Verse", 2018],
  ["grandBudapest", "The Grand Budapest Hotel", 2014],
  ["getOut", "Get Out", 2017],
  ["lotr1", "The Lord of the Rings: The Fellowship of the Ring", 2001],
  ["lotr2", "The Lord of the Rings: The Two Towers", 2002],
  ["lotr3", "The Lord of the Rings: The Return of the King", 2003],
  ["pulpFiction", "Pulp Fiction", 1994],
  ["yourName", "Your Name.", 2016],
  ["oldboy", "Oldboy", 2003],
  ["halloween", "Halloween", 1978],
];
const SHOWS = [
  ["breakingBad", "Breaking Bad", 2008],
  ["severance", "Severance", 2022],
  ["theBear", "The Bear", 2022],
  ["dark", "Dark", 2017],
  ["chernobyl", "Chernobyl", 2019],
  ["squidGame", "Squid Game", 2021],
  ["theOffice", "The Office", 2005],
  ["lastOfUs", "The Last of Us", 2023],
  ["attackOnTitan", "Attack on Titan", 2013],
  ["frieren", "Frieren: Beyond Journey's End", 2023],
  ["cowboyBebop", "Cowboy Bebop", 1998],
  ["deathNote", "Death Note", 2006],
];

async function mediaFromShow(slug, id) {
  const d = await tmdb(`/tv/${id}`);
  const anime =
    d.genres.some((g) => g.id === 16) &&
    (d.original_language === "ja" || d.origin_country.includes("JP"));
  const seasons = [];

  for (const s of d.seasons.filter((s) => s.season_number > 0).slice(0, 9)) {
    const season = await tmdb(`/tv/${id}/season/${s.season_number}`);
    seasons.push({
      number: season.season_number,
      title: season.name,
      airDate: date(season.air_date),
      coverUrl: img(season.poster_path),
      episodes: season.episodes.map((e) => ({
        number: e.episode_number,
        title: e.name,
        airDate: date(e.air_date),
        runtimeMin: e.runtime ?? null,
        stillUrl: img(e.still_path, "w300"),
      })),
    });
  }

  return {
    slug,
    type: anime ? "ANIME" : "SERIES",
    externalId: String(id),
    title: d.name,
    coverUrl: img(d.poster_path),
    backdropUrl: img(d.backdrop_path, "w1280"),
    overview: d.overview,
    releaseDate: date(d.first_air_date),
    status: d.status,
    genres: d.genres.map((g) => g.name),
    originCountries: d.origin_country ?? [],
    runtimeMin:
      d.episode_run_time?.[0] ?? seasons[0]?.episodes[0]?.runtimeMin ?? null,
    seasons,
  };
}

async function fetchMedia() {
  const media = [];
  const sagas = new Map();

  for (const [slug, query, year] of MOVIES) {
    const found = await tmdb("/search/movie", {
      query,
      primary_release_year: year,
    });
    const d = await tmdb(`/movie/${found.results[0].id}`);
    const collection = d.belongs_to_collection;

    if (collection && !sagas.has(collection.id)) {
      const c = await tmdb(`/collection/${collection.id}`);
      sagas.set(collection.id, {
        key: `TMDB:${c.id}`,
        title: c.name,
        members: c.parts
          .filter((p) => p.release_date)
          .sort((a, b) => a.release_date.localeCompare(b.release_date))
          .map((p) => ({
            sourceId: String(p.id),
            title: p.title,
            coverUrl: img(p.poster_path),
            releaseDate: p.release_date,
          })),
      });
    }

    media.push({
      slug,
      type: "MOVIE",
      externalId: String(d.id),
      title: d.title,
      coverUrl: img(d.poster_path),
      backdropUrl: img(d.backdrop_path, "w1280"),
      overview: d.overview,
      releaseDate: date(d.release_date),
      status: d.status,
      genres: d.genres.map((g) => g.name),
      originCountries: d.origin_country ?? [],
      runtimeMin: d.runtime,
      sagaKey: collection ? `TMDB:${collection.id}` : null,
      seasons: [],
    });
  }

  for (const [slug, query, year] of SHOWS) {
    const found = await tmdb("/search/tv", {
      query,
      first_air_date_year: year,
    });
    media.push(await mediaFromShow(slug, found.results[0].id));
  }

  // Shows with episodes still to come, so the calendar has something to show.
  const airing = { results: [] };

  for (const page of [1, 2, 3, 4]) {
    airing.results.push(...(await tmdb("/tv/on_the_air", { page })).results);
  }

  const known = new Set(media.map((m) => m.externalId));
  let n = 0;

  for (const r of airing.results) {
    if (n === 3) break;
    // Talk shows, news, soaps and reality have hundreds of episodes.
    if (
      known.has(String(r.id)) ||
      r.genre_ids.some((g) => [10763, 10764, 10766, 10767, 99].includes(g))
    )
      continue;
    const d = await tmdb(`/tv/${r.id}`);
    if (
      d.adult ||
      d.number_of_seasons > 6 ||
      d.number_of_episodes > 90 ||
      !d.poster_path ||
      !d.overview ||
      !d.next_episode_to_air ||
      !["en", "fr"].includes(d.original_language)
    )
      continue;
    media.push(await mediaFromShow(`airing${++n}`, r.id));
  }

  return { media, mediaSagas: [...sagas.values()] };
}

const GAMES = [
  ["eldenRing", "Elden Ring"],
  ["hades", "Hades"],
  ["witcher3", "The Witcher 3: Wild Hunt"],
  ["witcher2", "The Witcher 2: Assassins of Kings"],
  ["hollowKnight", "Hollow Knight"],
  ["celeste", "Celeste"],
  ["stardew", "Stardew Valley"],
  ["zelda", "The Legend of Zelda: Breath of the Wild"],
  ["baldursGate", "Baldur's Gate III"],
  ["portal2", "Portal 2"],
  ["portal", "Portal"],
  ["outerWilds", "Outer Wilds"],
  ["discoElysium", "Disco Elysium"],
  ["balatro", "Balatro"],
];

async function fetchGames() {
  const { access_token } = await json(
    `https://id.twitch.tv/oauth2/token?${new URLSearchParams({
      client_id: env.TWITCH_CLIENT_ID,
      client_secret: env.TWITCH_CLIENT_SECRET,
      grant_type: "client_credentials",
    })}`,
    { method: "POST" },
  );

  const igdb = async (endpoint, body) => {
    await sleep(300);
    return json(`https://api.igdb.com/v4/${endpoint}`, {
      method: "POST",
      body,
      headers: {
        "Client-ID": env.TWITCH_CLIENT_ID,
        Authorization: `Bearer ${access_token}`,
      },
    });
  };

  const cover = (c, size = "t_cover_big") =>
    c
      ? `https://images.igdb.com/igdb/image/upload/${size}/${c.image_id}.jpg`
      : null;
  const day = (s) => (s ? new Date(s * 1000).toISOString().slice(0, 10) : null);
  const games = [];
  const sagas = new Map();

  for (const [slug, name] of GAMES) {
    const rows = await igdb(
      "games",
      `fields name, summary, first_release_date, cover.image_id, artworks.image_id, genres.name, platforms.name, total_rating_count; where name = "${name}" & game_type = 0; sort total_rating_count desc; limit 5;`,
    );
    const g = rows.sort(
      (a, b) => (b.total_rating_count ?? 0) - (a.total_rating_count ?? 0),
    )[0];

    if (!g) {
      console.warn(`game not found: ${name}`);
      continue;
    }

    const [ttb] = await igdb(
      "game_time_to_beats",
      `fields hastily, normally, completely, count; where game_id = ${g.id};`,
    );
    const memberships = await igdb(
      "collection_memberships",
      `fields collection.id, collection.name; where game = ${g.id} & type = 1; limit 5;`,
    );
    let sagaKey = null;
    const collection = memberships[0]?.collection;

    if (collection) {
      const members = await igdb(
        "collection_memberships",
        `fields game.name, game.cover.image_id, game.first_release_date, game.game_type; where collection = ${collection.id} & type = 1; limit 100;`,
      );
      const list = members
        .map((m) => m.game)
        .filter((m) => m && m.game_type === 0 && m.first_release_date)
        .sort((a, b) => a.first_release_date - b.first_release_date);

      if (list.length > 1) {
        sagaKey = `IGDB:${collection.id}`;
        sagas.set(sagaKey, {
          key: sagaKey,
          title: collection.name,
          members: list.map((m) => ({
            sourceId: String(m.id),
            title: m.name,
            coverUrl: cover(m.cover),
            releaseDate: day(m.first_release_date),
          })),
        });
      }
    }

    const min = (s) => (s ? Math.round(s / 60) : null);
    games.push({
      slug,
      externalId: String(g.id),
      title: g.name,
      coverUrl: cover(g.cover),
      backdropUrl: cover(g.artworks?.[0], "t_1080p"),
      overview: g.summary ?? null,
      releaseDate: day(g.first_release_date),
      genres: g.genres?.map((x) => x.name) ?? [],
      platforms: g.platforms?.map((x) => x.name) ?? [],
      timeToBeatHastilyMin: min(ttb?.hastily),
      timeToBeatNormallyMin: min(ttb?.normally),
      timeToBeatCompletelyMin: min(ttb?.completely),
      timeToBeatSubmissions: ttb?.count ?? null,
      sagaKey,
    });
  }

  return { games, gameSagas: [...sagas.values()] };
}

const BOOKS = [
  ["dune", "Dune", "Frank Herbert", ["Science-Fiction"]],
  ["duneMessiah", "Dune Messiah", "Frank Herbert", ["Science-Fiction"]],
  ["hailMary", "Project Hail Mary", "Andy Weir", ["Science-Fiction"]],
  ["fondation", "Foundation", "Isaac Asimov", ["Science-Fiction"]],
  ["fahrenheit", "Fahrenheit 451", "Ray Bradbury", ["Dystopie"]],
  ["hobbit", "The Hobbit", "J. R. R. Tolkien", ["Fantasy"]],
  ["etranger", "L'Étranger", "Albert Camus", ["Classique"]],
  ["petitPrince", "Le Petit Prince", "Antoine de Saint-Exupéry", ["Conte"]],
  [
    "leftHand",
    "The Left Hand of Darkness",
    "Ursula K. Le Guin",
    ["Science-Fiction"],
  ],
  [
    "colourOfMagic",
    "The Colour of Magic",
    "Terry Pratchett",
    ["Fantasy", "Humour"],
  ],
  ["frankenstein", "Frankenstein", "Mary Shelley", ["Horreur", "Classique"]],
  [
    "prideAndPrejudice",
    "Pride and Prejudice",
    "Jane Austen",
    ["Romance", "Classique"],
  ],
  [
    "monteCristo",
    "Le Comte de Monte-Cristo",
    "Alexandre Dumas",
    ["Aventure", "Classique"],
  ],
  ["nameOfTheWind", "The Name of the Wind", "Patrick Rothfuss", ["Fantasy"]],
];

async function fetchBooks() {
  const books = [];

  for (const [slug, title, author, genres] of BOOKS) {
    await sleep(500);
    const found = await json(
      `https://openlibrary.org/search.json?${new URLSearchParams({
        title,
        author,
        limit: "1",
        fields:
          "key,title,author_name,cover_i,first_publish_year,number_of_pages_median",
      })}`,
    );
    const doc = found.docs[0];

    if (!doc) {
      console.warn(`book not found: ${title}`);
      continue;
    }

    const externalId = doc.key.replace("/works/", "");
    const work = await json(`https://openlibrary.org/works/${externalId}.json`);
    const description =
      typeof work.description === "string"
        ? work.description
        : work.description?.value;
    books.push({
      slug,
      externalId,
      title: doc.title,
      authors: doc.author_name?.slice(0, 2) ?? [author],
      coverUrl: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
        : null,
      overview:
        description
          ?.split(/\r?\n\s*(?:---|\(\[|\[source)/i)[0]
          .trim()
          .slice(0, 600) ?? null,
      releaseDate: doc.first_publish_year
        ? `${doc.first_publish_year}-01-01`
        : null,
      genres,
      pageCount: doc.number_of_pages_median ?? 320,
    });
  }

  return books;
}

const ALBUMS = [
  ["ram", "Daft Punk", "Random Access Memories", ["Electro", "Disco"]],
  ["discovery", "Daft Punk", "Discovery", ["Electro", "House"]],
  ["inRainbows", "Radiohead", "In Rainbows", ["Rock alternatif"]],
  ["okComputer", "Radiohead", "OK Computer", ["Rock alternatif"]],
  ["kindOfBlue", "Miles Davis", "Kind of Blue", ["Jazz"]],
  ["abbeyRoad", "The Beatles", "Abbey Road", ["Rock"]],
  ["rumours", "Fleetwood Mac", "Rumours", ["Rock", "Pop"]],
  ["dummy", "Portishead", "Dummy", ["Trip-hop"]],
  ["moonSafari", "Air", "Moon Safari", ["Electro", "Downtempo"]],
  ["thriller", "Michael Jackson", "Thriller", ["Pop"]],
  ["blonde", "Frank Ocean", "Blonde", ["R&B"]],
  ["currents", "Tame Impala", "Currents", ["Psyché", "Pop"]],
  ["darkSide", "Pink Floyd", "The Dark Side of the Moon", ["Rock progressif"]],
  [
    "miseducation",
    "Lauryn Hill",
    "The Miseducation of Lauryn Hill",
    ["Soul", "Hip-hop"],
  ],
];

async function fetchAlbums() {
  const albums = [];

  const mb = async (path) => {
    await sleep(2000);
    return json(`https://musicbrainz.org/ws/2${path}`);
  };

  for (const [slug, artist, title, genres] of ALBUMS) {
    const query = `releasegroup:"${title}" AND artist:"${artist}" AND primarytype:album`;
    const found = await mb(
      `/release-group/?${new URLSearchParams({ query, limit: "5", fmt: "json" })}`,
    );
    const group =
      found["release-groups"].find(
        (g) =>
          !g["secondary-types"]?.length &&
          g.title.toLowerCase() === title.toLowerCase(),
      ) ?? found["release-groups"][0];
    const releases = await mb(
      `/release?release-group=${group.id}&status=official&inc=recordings+media&limit=1&fmt=json`,
    );
    const tracks =
      releases.releases[0]?.media.flatMap((m) => m.tracks ?? []) ?? [];
    const ms = tracks.reduce((sum, t) => sum + (t.length ?? 0), 0);
    const coverUrl = `https://coverartarchive.org/release-group/${group.id}/front-250`;
    const cover = await fetch(coverUrl, { headers: { "User-Agent": UA } });
    albums.push({
      slug,
      externalId: group.id,
      title: group.title,
      artists: [artist],
      coverUrl: cover.ok ? coverUrl : null,
      releaseDate:
        group["first-release-date"]?.length === 10
          ? group["first-release-date"]
          : null,
      genres,
      albumType: "Album",
      trackCount: tracks.length || null,
      runtimeMin: ms ? Math.round(ms / 60000) : null,
    });
  }

  return albums;
}

const [{ media, mediaSagas }, { games, gameSagas }, books, albums] =
  await Promise.all([fetchMedia(), fetchGames(), fetchBooks(), fetchAlbums()]);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify(
    { media, mediaSagas, games, gameSagas, books, albums },
    null,
    1,
  ) + "\n",
);

for (const m of media)
  console.warn(
    "media",
    m.slug,
    m.type,
    m.externalId,
    m.title,
    m.releaseDate,
    m.seasons.length
      ? `${m.seasons.length}s ${m.seasons.flatMap((s) => s.episodes).length}e ${m.status}`
      : "",
  );
for (const g of games)
  console.warn(
    "game",
    g.slug,
    g.externalId,
    g.title,
    g.releaseDate,
    g.sagaKey ?? "",
  );
for (const b of books)
  console.warn(
    "book",
    b.slug,
    b.externalId,
    b.title,
    b.authors[0],
    b.coverUrl ? "" : "NO COVER",
  );
for (const a of albums)
  console.warn(
    "album",
    a.slug,
    a.externalId,
    a.title,
    a.releaseDate,
    a.trackCount,
    a.coverUrl ? "" : "NO COVER",
  );
for (const s of [...mediaSagas, ...gameSagas])
  console.warn("saga", s.key, s.title, s.members.length);
