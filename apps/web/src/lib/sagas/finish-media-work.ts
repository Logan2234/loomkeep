import {
  bulkUpdateLibraryEntries,
  upsertLibraryEntry,
} from "#lib/api/client.js";
import type { SagaMemberDto } from "#lib/api/generated/contracts.js";

/**
 * Finishes a work of a saga, tracked or not; false when there was nothing to
 * mark. A film completes through its status, a season through its episodes,
 * which the bulk endpoint marks: a dropped one has to be taken up again first,
 * or it would stay dropped with every episode watched.
 */
export async function finishMediaWork({
  source,
  sourceId,
  type,
}: SagaMemberDto): Promise<boolean> {
  const work = { source, sourceId, type };

  if (type === "MOVIE") {
    await upsertLibraryEntry({ ...work, status: "COMPLETED" });
    return true;
  }

  const entry = await upsertLibraryEntry({ ...work, status: "PLANNED" });
  const { updated } = await bulkUpdateLibraryEntries({
    ids: [entry.id],
    status: "COMPLETED",
  });
  return updated > 0;
}
