import {
  createGameSession,
  deleteGameSession,
  getGameSessions,
  updateGameSession,
} from "#lib/api/games.js";
import type {
  CreateGameSessionDto,
  GamePlaythroughDto,
  GameSessionDto,
  GameSessionSummaryDto,
  UpdateGameSessionDto,
} from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { m } from "#lib/paraglide/messages.js";
import type { SessionDomainAdapter } from "#lib/sessions/session-domain.js";
import { formatSessionMinutes } from "#lib/sessions/session-presentation.js";

export const GAME_SESSIONS: SessionDomainAdapter<
  GameSessionDto,
  GamePlaythroughDto,
  GameSessionSummaryDto,
  CreateGameSessionDto,
  UpdateGameSessionDto
> = {
  timerDomain: "GAMES",
  doneStatus: "COMPLETED",
  quickDurations: [15, 30, 60, 120],
  defaultDuration: 60,
  durationRequired: true,
  emptyArt: "controller",
  keys: {
    root: keys.games.sessionsRoot,
    page: keys.games.sessions,
    stats: keys.stats.games,
  },
  api: {
    list: getGameSessions,
    create: createGameSession,
    update: updateGameSession,
    remove: deleteGameSession,
  },
  cycleNumber: (session) => session.playthroughNumber,
  activeCycle: (summary) => summary.activePlaythrough,
  restoreBody: () => ({}),
  messages: {
    again: m.session_again_game,
    resume: m.session_resume_game,
    historyOnly: m.session_history_only,
    cycleHelp: m.game_cycle_explainer,
    cycleDone: m.session_cycle_done_game,
    rowLabel: () => null,
    addShort: m.game_session_add_short,
    addTitle: m.game_session_add_title,
    notesPlaceholder: m.game_session_notes_placeholder,
    historyDescription: (count) =>
      count === 1
        ? m.game_session_history_grouped_one()
        : m.game_session_history_grouped_many({ count }),
    historyItem: (session) =>
      session.playthroughNumber === null
        ? m.game_session_history_standalone()
        : m.game_session_history_item(),
    cycle: (number) => m.game_cycle_current({ number }),
    completed: (count) =>
      count === 1
        ? m.game_cycle_completed_one()
        : m.game_cycle_completed_many({ count }),
    completedDetail: (playthrough) =>
      m.game_cycle_completed_detail({
        number: playthrough.number,
        duration: formatSessionMinutes(playthrough.trackedMinutes),
      }),
    restart: m.session_cycle_restart_game,
    restartHelp: m.session_cycle_restart_game_help,
    continue: m.session_cycle_continue_game,
    continueHelp: m.session_cycle_continue_game_help,
    historyOnlyHelp: m.session_cycle_history_only_game_help,
  },
};
