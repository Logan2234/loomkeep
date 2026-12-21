import {
  lidarrList,
  radarrList,
  sonarrList,
  type ArrFeedItem,
} from "./arr-feed.util";

const ITEMS: ArrFeedItem[] = [
  {
    title: "Heat",
    type: "MOVIE",
    externalIds: [
      { source: "TMDB", externalId: "949" },
      { source: "IMDB", externalId: "tt0113277" },
    ],
  },
  // No IMDb id: Radarr would have to guess from the title.
  {
    title: "Obscure",
    type: "MOVIE",
    externalIds: [{ source: "TMDB", externalId: "1" }],
  },
  {
    title: "Severance",
    type: "SERIES",
    externalIds: [
      { source: "TMDB", externalId: "95396" },
      { source: "TVDB", externalId: "371980" },
    ],
  },
  {
    title: "Frieren",
    type: "ANIME",
    externalIds: [{ source: "TVDB", externalId: "424536" }],
  },
  { title: "Unknown series", type: "SERIES", externalIds: [] },
];

describe("radarrList", () => {
  it("lists the films Radarr can find by IMDb id, in its StevenLu shape", () => {
    expect(radarrList(ITEMS)).toEqual([
      { title: "Heat", imdb_id: "tt0113277" },
    ]);
  });
});

describe("sonarrList", () => {
  it("lists the series and anime Sonarr can find by TVDB id, as numbers", () => {
    expect(sonarrList(ITEMS)).toEqual([
      { title: "Severance", tvdbId: 371980 },
      { title: "Frieren", tvdbId: 424536 },
    ]);
  });
});

describe("lidarrList", () => {
  it("sends each artist once, by MusicBrainz id, in order", () => {
    expect(
      lidarrList([
        { artistId: "radiohead", name: "Radiohead" },
        { artistId: "bjork", name: "Björk" },
        { artistId: "radiohead", name: "Radiohead" },
      ]),
    ).toEqual([
      { MusicBrainzId: "radiohead", artistName: "Radiohead" },
      { MusicBrainzId: "bjork", artistName: "Björk" },
    ]);
  });

  it("leaves out Various Artists, credited on compilations", () => {
    expect(
      lidarrList([
        {
          artistId: "89ad4ac3-39f7-470e-963a-56509c546377",
          name: "Various Artists",
        },
      ]),
    ).toEqual([]);
  });
});
