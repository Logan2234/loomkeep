import type {
  CreatorSource,
  GameCompanyRole,
  StudioKind,
  StudioWorkOrder,
} from "@loomkeep/shared/contracts";
import { getLocale } from "../paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

/** A person's page: identity and works, each with the viewer's status. */
export const getPersonPage = (source: CreatorSource, id: string) =>
  typedRequest("/creators/{source}/person/{id}", {
    params: { source, id },
    query: { lang: getLocale() },
  });

/** A production company's, a network's or a game company's page: identity, counts, best known titles. */
export const getStudioPage = (
  kind: StudioKind,
  source: CreatorSource,
  id: string,
) =>
  kind === "NETWORK"
    ? typedRequest("/creators/{source}/network/{id}", {
        params: { source, id },
        query: { lang: getLocale() },
      })
    : typedRequest("/creators/{source}/company/{id}", {
        params: { source, id },
        query: { lang: getLocale() },
      });

/** A studio's films or series, or the games a game company developed or published. */
export type StudioTab = "MOVIE" | "SERIES" | GameCompanyRole;

/** One page of a studio tab's works, 20 at a time. */
export const getStudioWorks = (
  kind: StudioKind,
  source: CreatorSource,
  id: string,
  query: { tab: StudioTab; order: StudioWorkOrder; page: number },
) => {
  const { tab, order, page } = query;
  const options = {
    params: { source, id },
    query: {
      ...(tab === "MOVIE" || tab === "SERIES" ? { type: tab } : { role: tab }),
      order,
      page: String(page),
      lang: getLocale(),
    },
  };
  return kind === "NETWORK"
    ? typedRequest("/creators/{source}/network/{id}/works", options)
    : typedRequest("/creators/{source}/company/{id}/works", options);
};
