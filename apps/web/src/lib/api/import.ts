import type {
  AnalyzeImportDto,
  CommitImportDto,
  ImportHistoryRunDto,
} from "#lib/api/generated/contracts.js";
import type { ImportSource, PagedResult } from "@loomkeep/shared/contracts";
import { LONG_REQUEST_TIMEOUT_MS, request } from "./core";
import { typedRequest } from "./generated/typed-request";

export const getImportAvailability = () => typedRequest("/import/availability");

export const getLastImportRun = () => typedRequest("/import/last-run");

export const getImportHistory = (page: number) =>
  request<PagedResult<ImportHistoryRunDto>>(`/import/history?page=${page}`);

export const analyzeImport = (source: ImportSource, body: AnalyzeImportDto) =>
  typedRequest("/import/{source}/analyze", {
    method: "POST",
    params: { source },
    body,
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

export const commitImport = (
  source: ImportSource,
  jobId: string,
  body: CommitImportDto,
) =>
  typedRequest("/import/{source}/{jobId}/commit", {
    method: "POST",
    params: { source, jobId },
    body,
  });

export const getImportJob = (jobId: string) =>
  typedRequest("/import/{jobId}", { params: { jobId } });
