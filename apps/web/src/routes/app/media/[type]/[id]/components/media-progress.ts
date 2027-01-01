import type {
  LibraryEntryDto,
  MediaDetailDto,
} from "#lib/api/generated/contracts.js";
import { timeLeftToWatch } from "#lib/library/pile.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import {
  countdownLabel,
  dayLabel,
  daysUntil,
  sentences,
  spanLabel,
  type WorkProgressWords,
} from "#lib/work/stage/progress-words.js";
import { episodesTimeLeft } from "@loomkeep/shared/rules";
import { announcedEpisode, isAired, viewingSeasons } from "./episodes";

/** How far the viewer is in a show, in the words its page opens with. */
export function seriesProgress(
  detail: Pick<
    MediaDetailDto,
    "type" | "runtimeMin" | "seasons" | "airingFinished"
  >,
  entry: Pick<
    LibraryEntryDto,
    "status" | "rewatching" | "rewatchStartedAt" | "timesSeen"
  >,
  /** At the viewer's pace, YYYY-MM-DD. */
  estimatedEnd: string | null,
  now: Date,
): WorkProgressWords | null {
  const seasons = viewingSeasons(detail.seasons, entry);
  const run = seasons
    .filter((season) => season.number !== 0)
    .flatMap((season) => season.episodes);
  if (run.length === 0) return null;

  const aired = run.filter((episode) => isAired(episode, now)).length;
  const watched = run.filter((episode) => episode.seen).length;
  const left = timeLeftToWatch(detail.type, detail.runtimeMin, seasons, now);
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
      text: sentences(
        aired === 1
          ? m.work_episodes_one()
          : m.work_episodes_many({ count: aired }),
        alreadySeen(entry),
      ),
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
        alreadySeen(entry),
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
        .join(", ")}.${
        entry.timesSeen > 1
          ? ` ${m.work_seen_times({ count: entry.timesSeen })}.`
          : ""
      }`,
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

/** Seen again, or a new season of a show already seen more than once. */
function alreadySeen(
  entry: Pick<LibraryEntryDto, "rewatching" | "timesSeen">,
): string | null {
  if (entry.timesSeen > 1)
    return m.work_already_seen_many({ count: entry.timesSeen });
  return entry.rewatching ? m.work_already_seen_one() : null;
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
