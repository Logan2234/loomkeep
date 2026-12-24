import { getImportJob } from "#lib/api/client.js";
import { resolveApiError } from "#lib/api/errors.js";
import type { ImportJobDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import type { AvailableImportSource } from "#lib/constants/import-sources.js";
import { onRealtimeEvent, socket } from "#lib/realtime/socket.js";
import type { ImportProgressEvent } from "@loomkeep/shared/contracts";
import { useQueryClient } from "@tanstack/svelte-query";

/**
 * Follows one import job until it settles, an analysis then its commit: its
 * progress comes from the socket, its outcome from the API.
 */
export function useImportJob(
  source: () => AvailableImportSource,
  handlers: {
    /** Completed or failed, once per job. */
    onsettled: (job: ImportJobDto) => void;
    /** The job could not be read. */
    onerror: (message: string) => void;
  },
) {
  const queryClient = useQueryClient();
  let job = $state<ImportJobDto | null>(null);
  // A new job id is a fresh query, so going from the analysis to the commit
  // never carries over stale state.
  let jobId = $state<string | null>(null);

  createApiQuery(() => ({
    key: keys.import.job(source(), jobId ?? ""),
    fetch: () => getImportJob(jobId!),
    enabled: !!jobId,
    onSuccess: (read) => {
      job = read;
      if (read.status !== "running") handlers.onsettled(read);
    },
    onError: (err) => handlers.onerror(resolveApiError(err)),
  }));

  // Merge running progress into the cache; once the job settles, the plan/report
  // only exist server-side, so the completion event triggers a real refetch
  // instead of guessing at the shape.
  $effect(() => {
    if (!jobId) return;
    const followed = jobId;
    const jobKey = keys.import.job(source(), followed);

    const apply = (payload: ImportProgressEvent) => {
      if (payload.jobId !== followed) return;

      if (payload.status !== "running") {
        void queryClient.invalidateQueries({ queryKey: jobKey });
        return;
      }

      queryClient.setQueryData<ImportJobDto>(jobKey, (old) =>
        old
          ? { ...old, progress: { done: payload.done, total: payload.total } }
          : old,
      );
    };

    const offEvent = onRealtimeEvent("import-progress", apply);

    // A dropped connection could have swallowed a tick or the final
    // completion event — reconnecting re-fetches the authoritative state.
    const refetchOnReconnect = () =>
      void queryClient.invalidateQueries({ queryKey: jobKey });
    socket.on("connect", refetchOnReconnect);

    return () => {
      offEvent();
      socket.off("connect", refetchOnReconnect);
    };
  });

  return {
    get job() {
      return job;
    },
    get percent() {
      if (!job || job.progress.total === 0) return 0;
      return Math.round((job.progress.done / job.progress.total) * 100);
    },
    follow(started: ImportJobDto) {
      job = started;
      jobId = started.id;
    },
    clear() {
      job = null;
    },
  };
}
