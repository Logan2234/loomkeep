import { describe, expect, it } from "vitest";
import { LANDING_LIBRARY } from "./landing-mock-data";
import { trendingWall } from "./landing-wall";

const TMDB = "https://image.tmdb.org/t/p/w342";
const IGDB = "https://images.igdb.com/igdb/image/upload/t_cover_big";
const covers = (wall: { cover: string | null }[]) =>
  wall.map((tile) => tile.cover);
const hosts = (shown: (string | null)[]) =>
  shown.flatMap((cover) => (cover ? [new URL(cover).host] : []));

describe("trendingWall", () => {
  it("puts trending films and games in the places of films and games", () => {
    const wall = trendingWall([
      `${TMDB}/a.jpg`,
      `${TMDB}/b.jpg`,
      `${IGDB}/g.jpg`,
    ]);
    const placeOf = (cover: string) => covers(wall).indexOf(cover);

    expect(LANDING_LIBRARY[placeOf(`${TMDB}/a.jpg`)].cover).toContain(TMDB);
    expect(LANDING_LIBRARY[placeOf(`${TMDB}/b.jpg`)].cover).toContain(TMDB);
    expect(LANDING_LIBRARY[placeOf(`${IGDB}/g.jpg`)].cover).toContain(IGDB);
  });

  it("keeps the books and albums however many films are trending", () => {
    const films = Array.from({ length: 60 }, (_, i) => `${TMDB}/${i}.jpg`);
    const shown = covers(trendingWall(films));

    expect(hosts(shown)).toContain("covers.openlibrary.org");
    expect(hosts(shown)).toContain("coverartarchive.org");
    expect(new Set(shown.filter((c) => c?.startsWith(TMDB))).size).toBe(
      shown.filter((c) => c?.startsWith(TMDB)).length,
    );
  });

  it("asks TMDB for the size of a tile, not of a work's page", () => {
    expect(
      covers(trendingWall(["https://image.tmdb.org/t/p/w500/a.jpg"])),
    ).toContain(`${TMDB}/a.jpg`);
  });

  it("shows the covers picked by hand when nothing is trending", () => {
    expect(covers(trendingWall([])).slice(0, LANDING_LIBRARY.length)).toEqual(
      covers(LANDING_LIBRARY),
    );
  });
});
