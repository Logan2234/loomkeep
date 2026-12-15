import type {
  StarterAnswerBody,
  StarterCardBody,
} from "#lib/api/generated/contracts.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

/** The starter deck's domains (UX-09): those with a ranking of best-known works. */
export type StarterDomain = "MEDIA" | "GAMES" | "BOOKS" | "MUSIC";

/** The next ten best-known works of a domain the user hasn't answered. */
export const getStarterDeck = (domain: StarterDomain) =>
  typedRequest("/starter/{domain}", {
    params: { domain },
    query: { lang: getLocale() },
  });

export const answerStarterCard = (body: StarterAnswerBody) =>
  typedRequest("/starter/answers", { method: "POST", body });

export const undoStarterCard = (body: StarterCardBody) =>
  typedRequest("/starter/answers/undo", { method: "POST", body });

/** Counts a lot played to the end; answers the domain's new count. */
export const finishStarterLot = (domain: StarterDomain) =>
  typedRequest("/starter/{domain}/lots", {
    method: "POST",
    params: { domain },
  });
