/** What one call of a bulk endpoint answers. */
interface BatchResult {
  updated: number;
  skipped: number;
  /** More entries match the filters: the `after` of the next call. */
  next?: string | null;
}

/**
 * Runs a bulk action to its end: a target given by filters is processed a
 * batch per call (the API caps it), each call resuming where the last ended.
 * `stop.requested` ends it after the batch under way: what was done stays.
 */
export async function runInBatches<D extends object>(
  dto: D,
  call: (dto: D & { after?: string }) => Promise<BatchResult>,
  {
    onProgress,
    stop,
  }: {
    onProgress?: (done: number) => void;
    stop?: { requested: boolean };
  } = {},
): Promise<{ updated: number; skipped: number; stopped: boolean }> {
  let updated = 0;
  let skipped = 0;
  let after: string | undefined;

  for (;;) {
    const result = await call(after === undefined ? dto : { ...dto, after });
    updated += result.updated;
    skipped += result.skipped;
    onProgress?.(updated + skipped);

    if (!result.next) return { updated, skipped, stopped: false };
    if (stop?.requested) return { updated, skipped, stopped: true };
    after = result.next;
  }
}
