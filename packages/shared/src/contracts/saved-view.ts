/** The domains a view can be saved on: those with a library page. */
export { WORK_DOMAINS as SAVED_VIEW_DOMAINS } from "../catalog/work-domains";
export type { WorkDomain as SavedViewDomain } from "../catalog/work-domains";

export const SAVED_VIEW_LIMITS = {
  /** Views a free account keeps, all libraries together. */
  free: 3,
  /** Views any account keeps: each one is a chip above the library filters. */
  max: 24,
  nameLength: 60,
  queryLength: 200,
} as const;
