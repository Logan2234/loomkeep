import type {
  StarterAnswerBody,
  StarterCardBody,
} from "#lib/api/generated/contracts.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import type { WorkDomain } from "@loomkeep/shared/catalog";
import { typedRequest } from "./generated/typed-request";

/** The next ten best-known works of a domain the user hasn't answered. */
export const getStarterDeck = (domain: WorkDomain) =>
  typedRequest("/starter/{domain}", {
    params: { domain },
    query: { lang: getLocale() },
  });

export const answerStarterCard = (body: StarterAnswerBody) =>
  typedRequest("/starter/answers", { method: "POST", body });

export const undoStarterCard = (body: StarterCardBody) =>
  typedRequest("/starter/answers/undo", { method: "POST", body });

/** Counts a lot played to the end; answers the domain's new count. */
export const finishStarterLot = (domain: WorkDomain) =>
  typedRequest("/starter/{domain}/lots", {
    method: "POST",
    params: { domain },
  });
