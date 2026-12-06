import type {
  CommentDto,
  CreateCommentBody,
  UpdateCommentBody,
  UserSummaryDto,
} from "#lib/api/generated/contracts.js";
import type { PagedResult } from "@loomkeep/shared/contracts";
import type {
  Emote,
  ReportCategory,
  ReportMotif,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { request } from "./core";
import { typedRequest } from "./generated/typed-request";

export const getCommentCount = (targetType: WorkTargetType, targetId: string) =>
  typedRequest("/comments/{type}/{id}/count", {
    params: { type: targetType, id: targetId },
  });

export const getComments = (
  targetType: WorkTargetType,
  targetId: string,
  page = 1,
  limit?: number,
) =>
  request<PagedResult<CommentDto>>(
    `/comments/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}?page=${page}${limit ? `&limit=${limit}` : ""}`,
  );

/**
 * One comment's replies, newest first — `getComments` only embeds a short
 * preview of each thread's tail.
 */
export const getCommentReplies = (id: string, page = 1) =>
  request<PagedResult<CommentDto>>(
    `/comments/${encodeURIComponent(id)}/replies?page=${page}`,
  );

export const getCommentParticipants = (
  targetType: WorkTargetType,
  targetId: string,
  query = "",
) =>
  request<UserSummaryDto[]>(
    `/comments/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/participants?q=${encodeURIComponent(query)}`,
  );

export const createComment = (body: CreateCommentBody) =>
  request<CommentDto>("/comments", { method: "POST", body });

export const updateComment = (id: string, body: UpdateCommentBody) =>
  request<CommentDto>(`/comments/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
  });

export const deleteComment = (id: string): Promise<void> =>
  typedRequest("/comments/{id}", { method: "DELETE", params: { id } });

export const reactToComment = (id: string, emote: Emote): Promise<void> =>
  typedRequest("/comments/{id}/react", {
    method: "POST",
    params: { id },
    body: { emote },
  });

export const unreactToComment = (id: string): Promise<void> =>
  typedRequest("/comments/{id}/react", { method: "DELETE", params: { id } });

export const reportComment = (
  id: string,
  category: ReportCategory,
  motif?: ReportMotif,
  reason?: string,
): Promise<void> =>
  typedRequest("/comments/{id}/report", {
    method: "POST",
    params: { id },
    body: { category, motif, reason },
  });

/** A discussion's comments and replies containing `query`, newest first. */
export const searchComments = (
  targetType: WorkTargetType,
  targetId: string,
  query: string,
) =>
  request<CommentDto[]>(
    `/comments/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/search?q=${encodeURIComponent(query)}`,
  );
