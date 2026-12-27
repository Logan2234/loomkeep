import { m } from "#lib/paraglide/messages.js";

/** "S1 E3": how the interface writes an episode wherever room is short. */
export const episodeLabel = (season: number, episode: number): string =>
  m.work_episode_short({ season, episode });
