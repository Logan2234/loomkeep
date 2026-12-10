import type { GameFranchiseDto } from "#lib/api/generated/contracts.js";

/**
 * The franchise a game's page opens on: the one its title names ("Super
 * Smash Bros." for Ultimate, which IGDB files under 27), else IGDB's first.
 */
export function defaultFranchise(
  title: string,
  franchises: GameFranchiseDto[],
): GameFranchiseDto | undefined {
  const lower = title.toLowerCase();
  return (
    franchises.find((f) => lower.includes(f.name.toLowerCase())) ??
    franchises[0]
  );
}
