export function episodeCode(
  season: number | null,
  episode: number | null,
): string {
  return `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
}

export function progressPercent(
  progress:
    { watchedEpisodes: number; totalEpisodes: number } | null | undefined,
): number {
  if (!progress || progress.totalEpisodes === 0) return 0;
  const { watchedEpisodes, totalEpisodes } = progress;
  const percent = Math.round((watchedEpisodes / totalEpisodes) * 100);
  // 466 of 467 isn't finished, nor 1 of 467 unstarted.
  if (watchedEpisodes > 0 && watchedEpisodes < totalEpisodes)
    return Math.min(99, Math.max(1, percent));
  return percent;
}
