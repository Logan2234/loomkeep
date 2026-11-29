/** A saga from the viewer's own library, for the "Sagas" view. */
export interface LibrarySagaDto<M> {
  key: string;
  title: string;
  members: M[];
  /**
   * What's next: the first released work not seen, or else the announced
   * one. Null once the saga is finished.
   */
  next: M | null;
  /** Finished (or caught-up) works, out of `released`. */
  seen: number;
  released: number;
  /** When the viewer last touched a work of the saga. */
  lastActivityAt: string;
  /** When the viewer last finished a work of the saga, if ever. */
  finishedAt: string | null;
}

export interface LibrarySagasDto<M> {
  /** At least one work finished and one released work still to see. */
  inProgress: LibrarySagaDto<M>[];
  /** Everything released is seen, and a sequel is announced. */
  waiting: LibrarySagaDto<M>[];
  /** Everything seen or dropped, nothing announced. */
  finished: LibrarySagaDto<M>[];
}

export const LIBRARY_SAGA_SORTS = ["recent", "title", "progress"] as const;
export type LibrarySagaSort = (typeof LIBRARY_SAGA_SORTS)[number];
