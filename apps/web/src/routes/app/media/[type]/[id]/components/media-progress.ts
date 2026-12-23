import type {
  LibraryEntryDto,
  MediaDetailDto,
} from "#lib/api/generated/contracts.js";
import { timeLeftToWatch } from "#lib/library/pile.js";
import { m } from "#lib/paraglide/messages.js";
import { formatDate, formatRuntime } from "#lib/ui/format.js";
import { episodesTimeLeft } from "@loomkeep/shared/rules";
import { announcedEpisode, isAired } from "./episodes";

export interface WorkProgressWords {
  title: string;
  text: string | null;
  /** 0 to 1; null when the work has no bar. */
  share: number | null;
  done: boolean;
  /** The end of the bar still to air, 0 to 1. */
  waiting: number;
}

const sentences = (...parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(" ") || null;

/** "2 February", with its year when it isn't this one. */
export function dayLabel(day: string | Date, now: Date): string {
  const date = new Date(
    typeof day === "string" ? `${day.slice(0, 10)}T12:00:00` : day,
  );
  return formatDate(date, {
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function daysUntil(day: string, now: Date): number {
  const date = new Date(`${day.slice(0, 10)}T12:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export const countdownLabel = (days: number): string =>
  days <= 0
    ? m.common_today()
    : days === 1
      ? m.common_tomorrow()
      : m.media_airing_in_days({ days });

/** "in 5 months", from the first viewing to the last; null under two days. */
export function spanLabel(from: string, to: string): string | null {
  const days = Math.round(
    (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000,
  );
  if (days < 2) return null;
  if (days < 60) return m.work_took_days({ count: days });
  const months = Math.round(days / 30.4);
  return months < 24
    ? m.work_took_months({ count: months })
    : m.work_took_years({ count: Math.round(months / 12) });
}

/** How far the viewer is in a show, in the words its page opens with. */
export function seriesProgress(
  detail: Pick<
    MediaDetailDto,
    "type" | "runtimeMin" | "seasons" | "airingFinished"
  >,
  entry: Pick<LibraryEntryDto, "status" | "rewatching">,
  /** At the viewer's pace, YYYY-MM-DD. */
  estimatedEnd: string | null,
  now: Date,
): WorkProgressWords | null {
  const run = detail.seasons
    .filter((season) => season.number !== 0)
    .flatMap((season) => season.episodes);
  if (run.length === 0) return null;

  const aired = run.filter((episode) => isAired(episode, now)).length;
  const watched = run.filter((episode) => episode.seen).length;
  const left = timeLeftToWatch(
    detail.type,
    detail.runtimeMin,
    detail.seasons,
    now,
  );
  const base = {
    share: watched / run.length,
    waiting: (run.length - aired) / run.length,
    done: false,
  };
  const count = (
    watched === 1 ? m.work_episodes_watched_one : m.work_episodes_watched_many
  )({ watched, total: aired });

  if (entry.status === "DROPPED") {
    return { ...base, title: m.work_dropped(), text: count };
  }

  if (left && watched === 0) {
    return {
      ...base,
      title: m.work_time_to_watch({ time: timeLabel(left) }),
      text:
        aired === 1
          ? m.work_episodes_one()
          : m.work_episodes_many({ count: aired }),
    };
  }

  if (left) {
    return {
      ...base,
      title: m.work_time_left({ time: timeLabel(left) }),
      text: sentences(
        count,
        estimatedEnd &&
          (detail.airingFinished ? m.work_pace_finish : m.work_pace_caught_up)({
            date: dayLabel(estimatedEnd, now),
          }),
      ),
    };
  }

  if (entry.status === "COMPLETED") {
    const minutes = episodesTimeLeft(
      detail.type,
      detail.runtimeMin,
      run.filter((episode) => isAired(episode, now)),
    ).minutes;
    const dates = run
      .flatMap((episode) => episode.watches)
      .flatMap((watch) => (watch.watchedAt ? [watch.watchedAt] : []))
      .sort();
    return {
      ...base,
      done: true,
      share: 1,
      waiting: 0,
      title: m.work_series_finished(),
      text: `${[
        aired === 1
          ? m.media_episode_count_one({ count: 1 })
          : m.media_season_episode_count({ count: aired }),
        formatRuntime(minutes),
        dates.length > 1 ? spanLabel(dates[0], dates.at(-1)!) : null,
      ]
        .filter(Boolean)
        .join(", ")}.`,
    };
  }

  // Everything out is seen: what remains is a wait.
  const next = announcedEpisode(detail.seasons, now);
  const day = next?.episode.airDate;
  return {
    ...base,
    done: true,
    title: m.work_caught_up(),
    text:
      next && day
        ? m.work_next_episode({
            season: next.seasonNumber,
            episode: next.episode.number,
            when: countdownLabel(daysUntil(day, now)).toLowerCase(),
            date: dayLabel(day, now),
          })
        : m.work_next_unknown(),
  };
}

/** A film has no bar: seen, or how long it is. */
export function movieProgress(
  detail: Pick<MediaDetailDto, "runtimeMin" | "movieRelease">,
  entry: Pick<
    LibraryEntryDto,
    "status" | "finishedAt" | "replays" | "lastWatchedAt" | "rewatching"
  > | null,
  upcoming: boolean,
  now: Date,
): WorkProgressWords | null {
  const words = { share: null, waiting: 0, done: false };

  if (upcoming) {
    const release = detail.movieRelease;
    if (!release?.localDate) return null;
    return {
      ...words,
      title: countdownLabel(daysUntil(release.localDate, now)),
      text: (release.localType === "digital"
        ? m.work_release_digital
        : m.work_release_cinema)({ date: dayLabel(release.localDate, now) }),
    };
  }

  if (!entry) return null;

  const length = detail.runtimeMin
    ? m.work_time_to_watch({ time: formatRuntime(detail.runtimeMin) })
    : null;
  const viewings =
    (entry.status === "COMPLETED" || entry.rewatching ? 1 : 0) +
    entry.replays.length;

  if (viewings > 0) {
    const last = entry.lastWatchedAt ?? entry.finishedAt;
    return {
      ...words,
      done: !entry.rewatching,
      title: entry.rewatching
        ? m.media_movie_rewatching()
        : viewings === 1
          ? m.work_seen_once()
          : m.work_seen_times({ count: viewings }),
      text: last
        ? (viewings === 1 ? m.work_on_date : m.work_last_on_date)({
            date: dayLabel(new Date(last), now),
          })
        : null,
    };
  }

  if (entry.status === "DROPPED") {
    return { ...words, title: m.work_dropped(), text: length && `${length}.` };
  }

  return length ? { ...words, title: length, text: null } : null;
}

const timeLabel = (left: { minutes: number; estimated: boolean }) =>
  `${left.estimated ? "~" : ""}${formatRuntime(left.minutes)}`;
