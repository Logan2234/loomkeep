import { LANDING_LIBRARY } from "./landing-mock-data";

// Tilted, the wall needs more rows than the library fills.
const WALL = [...LANDING_LIBRARY, ...LANDING_LIBRARY.slice(0, 16)];

const catalogOf = (cover: string): string => new URL(cover).host;

// TMDB covers come at the size of a work's page, twice what a tile needs.
const lighter = (cover: string): string => cover.replace("/w500/", "/w342/");

interface WallTile {
  title: string;
  cover: string | null;
}

/**
 * The wall behind the hero, wearing the covers the sign-in wall shows. A place
 * takes one from its own catalog, so films, games, books and albums keep their
 * share whatever is trending; a catalog that runs short leaves the cover
 * picked by hand.
 */
export function trendingWall(covers: string[]): WallTile[] {
  const left = [...covers];
  return WALL.map(({ title, cover }) => {
    const next = cover
      ? left.findIndex((other) => catalogOf(other) === catalogOf(cover))
      : -1;
    return {
      title,
      cover: next < 0 ? cover : lighter(left.splice(next, 1)[0]),
    };
  });
}

/** Until the covers are known: colours only, not to load two walls in a row. */
export const PENDING_WALL: WallTile[] = WALL.map(({ title }) => ({
  title,
  cover: null,
}));
