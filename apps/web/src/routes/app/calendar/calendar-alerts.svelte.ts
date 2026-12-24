import {
  updateGameEntry,
  updateLibraryEntry,
  updateMusicEntry,
} from "#lib/api/client.js";
import type { CalendarEntryDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { calendarTitle } from "#lib/media/calendar-entry.js";
import { m } from "#lib/paraglide/messages.js";
import { useQueryClient } from "@tanstack/svelte-query";

/**
 * The bells of the calendar. Muting is per show, not per episode: flipping one
 * row flips every upcoming episode of that series, since they all share the
 * entry.
 */
export function createCalendarAlerts() {
  const queryClient = useQueryClient();

  const alertsMut = createApiMutation(() => ({
    mutate: (args: {
      entryId: string;
      muted: boolean;
      title: string;
      movie: boolean;
      game: boolean;
      album: boolean;
    }) =>
      args.game
        ? updateGameEntry(args.entryId, {
            releaseAlertsEnabled: !args.muted,
          }).then(() => undefined)
        : args.album
          ? updateMusicEntry(args.entryId, {
              releaseAlertsEnabled: !args.muted,
            }).then(() => undefined)
          : updateLibraryEntry(
              args.entryId,
              args.movie
                ? { movieReleaseAlertsEnabled: !args.muted }
                : { episodeAlertsMuted: args.muted },
            ).then(() => undefined),
    onSuccess: (_, { entryId, muted }) =>
      queryClient.setQueryData<CalendarEntryDto[]>(
        keys.calendar.upcoming(),
        (prev) =>
          prev?.map((e) =>
            e.entryId === entryId ? { ...e, episodeAlertsMuted: muted } : e,
          ),
      ),
    successToast: (_, { muted, title, movie, game, album }) =>
      movie || game || album
        ? muted
          ? m.media_movie_reminder_disabled_toast()
          : game
            ? m.game_release_reminder_enabled_toast()
            : album
              ? m.music_release_reminder_enabled_toast()
              : m.media_movie_reminder_enabled_toast()
        : muted
          ? m.media_episode_alerts_muted_toast({ title })
          : m.media_episode_alerts_unmuted_toast({ title }),
    errorToast: true,
  }));

  return {
    get busy() {
      return alertsMut.loading;
    },
    toggle(e: CalendarEntryDto) {
      alertsMut.mutate({
        entryId: e.entryId,
        muted: !e.episodeAlertsMuted,
        title: calendarTitle(e),
        movie: e.mediaItem?.type === "MOVIE",
        game: !!e.game,
        album: !!e.album,
      });
    },
  };
}
