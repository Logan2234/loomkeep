import type { SessionCycleAction } from "@loomkeep/shared/enums";
import type { SessionDomainAdapter } from "./session-domain";

/** The pages of a session: where it stopped, or a bare count. */
export type SessionPages =
  { startPage: number; endPage: number } | { pagesRead: number };

/** What the V2's session window hands over. */
export interface SessionDraft {
  durationMinutes: number;
  /** YYYY-MM-DD. */
  occurredOn: string;
  notes: string | null;
  cycleAction?: SessionCycleAction;
  pages?: SessionPages;
}

export interface CycleChoice {
  action: SessionCycleAction;
  label: string;
  help: string;
}

type CycleWords = Pick<
  SessionDomainAdapter<never, never, never, never, never>["messages"],
  | "again"
  | "resume"
  | "restartHelp"
  | "continueHelp"
  | "historyOnly"
  | "historyOnlyHelp"
>;

/**
 * What a new session does to a work already finished or dropped, the likeliest
 * first. Empty for the others: there is nothing to ask.
 */
export function cycleChoices(
  status: string,
  doneStatus: string,
  words: CycleWords,
): CycleChoice[] {
  if (status !== "DROPPED" && status !== doneStatus) return [];
  return [
    ...(status === "DROPPED"
      ? [
          {
            action: "CONTINUE" as const,
            label: words.resume(),
            help: words.continueHelp(),
          },
        ]
      : []),
    {
      action: "RESTART" as const,
      label: words.again(),
      help: words.restartHelp(),
    },
    {
      action: "HISTORY_ONLY" as const,
      label: words.historyOnly(),
      help: words.historyOnlyHelp(),
    },
  ];
}

/** The pages as an update sends them: a range also says how many it holds. */
export function pagesUpdate(pages: SessionPages | undefined) {
  if (!pages) return {};
  return "pagesRead" in pages
    ? { pagesRead: pages.pagesRead, startPage: null, endPage: null }
    : { ...pages, pagesRead: pages.endPage - pages.startPage };
}
