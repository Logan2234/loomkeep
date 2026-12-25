import { normalizeAdminBackupInventory } from "#lib/admin/admin-backup-inventory.js";
import type {
  AdminUserOptionDto,
  InstanceSurveyAnswersRequestDto,
  MailTemplatePreviewDto,
  ModerationReasonBody,
  SendAdminBroadcastPushDto,
  SendTestEmailDto,
  UpdateAnnouncementRequestDto,
  UpdateInstanceSettingsRequestDto,
} from "#lib/api/generated/contracts.js";
import type { Locale } from "@loomkeep/shared/catalog";
import type {
  AdminCacheSort,
  AdminImportStatus,
  AdminUserFilter,
  AdminUserLibraryKind,
  AdminUserSort,
  PagedResult,
  TrendPeriod,
} from "@loomkeep/shared/contracts";
import {
  type ReportResolution,
  type SortOrder,
} from "@loomkeep/shared/contracts";
import type {
  Domain,
  Plan,
  Role,
  SecurityEventType,
} from "@loomkeep/shared/enums";
import { LONG_REQUEST_TIMEOUT_MS, request } from "./core";
import type {
  CreateAdminInvitationDto,
  FeatureFlagsDto,
  SendAdminTestPushDto,
} from "./generated/contracts";
import { typedRequest } from "./generated/typed-request";
import { limitParam, pageParam } from "./query-params";

export const getAdminServices = () => typedRequest("/admin/services");

export const getAdminFeatureFlags = () => typedRequest("/admin/feature-flags");

export const updateAdminFeatureFlags = (body: FeatureFlagsDto) =>
  typedRequest("/admin/feature-flags", { method: "PUT", body });

export const getAdminUpdateStatus = () => typedRequest("/admin/update");

export const getAdminUpgradeNotes = () => typedRequest("/admin/update/notes");

export const checkAdminUpdate = () =>
  typedRequest("/admin/update/check", { method: "POST" });

export const getAdminEmailTemplates = () => typedRequest("/admin/emails");

// Not migrated: the query is a fully dynamic Record<string, string> (one
// entry per template field), which @Query() overrides: Record<...> doesn't
// give the swagger plugin anything to describe — typedRequest sees no query
// shape at all for this route.
export function getAdminEmailPreview(
  key: string,
  locale: Locale,
  values: Record<string, string> = {},
): Promise<MailTemplatePreviewDto> {
  const params = new URLSearchParams({ locale, ...values });
  const suffix = params.size > 0 ? `?${params}` : "";
  return request(`/admin/emails/${key}/preview${suffix}`);
}

export const sendAdminTestEmail = (
  key: string,
  body: SendTestEmailDto,
): Promise<void> =>
  typedRequest("/admin/emails/{key}/test", {
    method: "POST",
    params: { key },
    body,
  });

export const sendAdminTestPush = (body: SendAdminTestPushDto) =>
  typedRequest("/admin/push/test", { method: "POST", body });

export function getAdminPushDevices(email: string) {
  return typedRequest("/admin/push/devices", { query: { email } });
}

export const getAdminPushSummary = () => typedRequest("/admin/push/summary");

export const sendAdminBroadcastPush = (body: SendAdminBroadcastPushDto) =>
  typedRequest("/admin/push/broadcast", { method: "POST", body });

export const getAdminOverview = () => typedRequest("/admin/overview");

export const getAdminAccountsStats = () =>
  typedRequest("/admin/stats/accounts");

export const getAdminNewAccountsTrend = (period: TrendPeriod) =>
  typedRequest("/admin/stats/accounts/new", { query: { period } });

export const getAdminCatalogueStats = () =>
  typedRequest("/admin/stats/catalogue");

export const getAdminSocialStats = () => typedRequest("/admin/stats/social");

export const getAdminSocialActivityTrend = (period: TrendPeriod) =>
  typedRequest("/admin/stats/social/activity", { query: { period } });

export const getAdminSystemStats = () => typedRequest("/admin/stats/system");

export const getAdminJobs = () => typedRequest("/admin/jobs");

export const getAdminDomainAccounts = () =>
  typedRequest("/admin/instance-settings/domain-accounts");

export const getAdminInstanceSettings = () =>
  typedRequest("/admin/instance-settings");

export const updateAdminInstanceSettings = (
  body: UpdateInstanceSettingsRequestDto,
) => typedRequest("/admin/instance-settings", { method: "PATCH", body });

export const getAdminSurvey = () => typedRequest("/admin/survey");

export const markAdminSurveyShown = (): Promise<void> =>
  typedRequest("/admin/survey/shown", { method: "POST" });

export const dismissAdminSurvey = (): Promise<void> =>
  typedRequest("/admin/survey/dismiss", { method: "POST" });

export const sendAdminSurvey = (
  body: InstanceSurveyAnswersRequestDto,
): Promise<void> => typedRequest("/admin/survey", { method: "POST", body });

/** Safe to retry: admin jobs are idempotent. */
export const runAdminJob = (key: string): Promise<void> =>
  typedRequest("/admin/jobs/{key}/run", { method: "POST", params: { key } });

export function getAdminUsers(
  filters: {
    search?: string;
    filter?: AdminUserFilter;
    page?: number;
    limit?: number;
    createdFrom?: string;
    createdTo?: string;
    activeFrom?: string;
    activeTo?: string;
    mfa?: string;
    newsletter?: string;
    push?: string;
    session?: string;
    domain?: string;
    sort?: AdminUserSort;
    dir?: SortOrder;
  } = {},
) {
  return typedRequest("/admin/users", {
    query: {
      search: filters.search,
      filter:
        filters.filter && filters.filter !== "all" ? filters.filter : undefined,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
      createdFrom: filters.createdFrom,
      createdTo: filters.createdTo,
      activeFrom: filters.activeFrom,
      activeTo: filters.activeTo,
      mfa: filters.mfa || undefined,
      newsletter: filters.newsletter || undefined,
      push: filters.push || undefined,
      session: filters.session || undefined,
      domain: filters.domain || undefined,
      sort: filters.sort === "created" ? undefined : filters.sort,
      dir: filters.dir === "asc" ? "asc" : undefined,
    },
  });
}

export const getAdminUser = (userId: string) =>
  typedRequest("/admin/users/{userId}", { params: { userId } });

export function getAdminInvitations(
  filters: { page?: number; query?: string; status?: string } = {},
) {
  return typedRequest("/admin/invitations", {
    query: {
      q: filters.query || undefined,
      status: filters.status || undefined,
      page: pageParam(filters.page),
    },
  });
}

export const createAdminInvitation = (body: CreateAdminInvitationDto) =>
  typedRequest("/admin/invitations", { method: "POST", body });

export const renewAdminInvitation = (id: string) =>
  typedRequest("/admin/invitations/{id}/renew", {
    method: "POST",
    params: { id },
  });

export const revokeAdminInvitation = (id: string) =>
  typedRequest("/admin/invitations/{id}/revoke", {
    method: "POST",
    params: { id },
  });

export function getAdminUserOptions(
  filters: { search?: string; page?: number; limit?: number } = {},
) {
  return typedRequest("/admin/users/options", {
    query: {
      search: filters.search || undefined,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
    },
  });
}

export function normalizeAdminUserOptionsPage(
  result: PagedResult<AdminUserOptionDto> | AdminUserOptionDto[],
  search = "",
): PagedResult<AdminUserOptionDto> {
  if (!Array.isArray(result)) return result;

  const query = search.trim().toLocaleLowerCase();
  const items = query
    ? result.filter((user) =>
        [user.id, user.email, user.displayName].some((value) =>
          value.toLocaleLowerCase().includes(query),
        ),
      )
    : result;

  return { items, hasMore: false };
}

export const getAdminUserLibraryStats = (userId: string) =>
  typedRequest("/admin/users/{userId}/library-stats", { params: { userId } });

export const getAdminUserLibrary = (
  userId: string,
  kind: AdminUserLibraryKind,
  page?: number,
) =>
  typedRequest("/admin/users/{userId}/library/{kind}", {
    params: { userId, kind },
    query: { page: pageParam(page) },
  });

export const getAdminUserSessions = (userId: string) =>
  typedRequest("/admin/users/{userId}/sessions", { params: { userId } });

export const revokeAdminUserSession = (
  userId: string,
  sessionId: string,
): Promise<void> =>
  typedRequest("/admin/users/{userId}/sessions/{sessionId}", {
    method: "DELETE",
    params: { userId, sessionId },
  });

export const revokeAllAdminUserSessions = (userId: string): Promise<void> =>
  typedRequest("/admin/users/{userId}/sessions", {
    method: "DELETE",
    params: { userId },
  });

export const updateAdminUserRole = (userId: string, role: Role) =>
  typedRequest("/admin/users/{userId}/role", {
    method: "PATCH",
    params: { userId },
    body: { role },
  });

export const updateAdminUserPlan = (
  userId: string,
  plan: Plan,
  expiresAt: string | null = null,
) =>
  typedRequest("/admin/users/{userId}/plan", {
    method: "PATCH",
    params: { userId },
    body: { plan, expiresAt },
  });

/** Adds (positive) or removes (negative) XP by hand; returns the new total. */
export const adjustAdminUserXp = (userId: string, amount: number) =>
  typedRequest("/admin/users/{userId}/xp-adjustments", {
    method: "POST",
    params: { userId },
    body: { amount },
  });

export const getAdminUserExport = (userId: string) =>
  typedRequest("/admin/users/{userId}/export", { params: { userId } });

export const getAdminUserReviews = (userId: string) =>
  typedRequest("/admin/users/{userId}/reviews", { params: { userId } });

export const getAdminUserComments = (userId: string) =>
  typedRequest("/admin/users/{userId}/comments", { params: { userId } });

/** Admin view bypasses follower visibility. */
export const getAdminUserFollowers = (userId: string) =>
  typedRequest("/admin/users/{userId}/followers", { params: { userId } });

/** Admin view bypasses following visibility. */
export const getAdminUserFollowing = (userId: string) =>
  typedRequest("/admin/users/{userId}/following", { params: { userId } });

/** Includes reports against comments authored by the account. */
export const getAdminUserReportsAgainst = (userId: string) =>
  typedRequest("/admin/users/{userId}/reports-against", { params: { userId } });

/** Admin view includes private lists. */
export const getAdminUserLists = (userId: string) =>
  typedRequest("/admin/users/{userId}/lists", { params: { userId } });

export const resendAdminUserVerification = (userId: string): Promise<void> =>
  typedRequest("/admin/users/{userId}/resend-verification", {
    method: "POST",
    params: { userId },
  });

export const sendAdminUserPasswordReset = (userId: string): Promise<void> =>
  typedRequest("/admin/users/{userId}/reset-password-link", {
    method: "POST",
    params: { userId },
  });

/** On an instance without e-mail: the reset link itself, to pass on. */
export const createAdminUserPasswordResetUrl = (userId: string) =>
  typedRequest("/admin/users/{userId}/reset-password-url", {
    method: "POST",
    params: { userId },
  });

/** Lifts a moderation suspension before its end date. */
export const reactivateAdminUser = (userId: string): Promise<void> =>
  typedRequest("/admin/users/{userId}/reactivate", {
    method: "POST",
    params: { userId },
  });

/** Cancels a self-requested deletion, at the account's request to support. */
export const cancelAdminUserDeletion = (userId: string): Promise<void> =>
  typedRequest("/admin/users/{userId}/deletion/cancel", {
    method: "POST",
    params: { userId },
  });

/** Permanently deletes an account and all its data. Irreversible. */
export const deleteAdminUser = (
  userId: string,
  reason: ModerationReasonBody,
): Promise<void> =>
  typedRequest("/admin/users/{userId}", {
    method: "DELETE",
    params: { userId },
    body: reason,
  });

export const getAdminNewsletterSends = () => typedRequest("/admin/newsletter");

export const getAdminNewsletterPreview = (id: string, locale: string) =>
  typedRequest("/admin/newsletter/{id}/preview", {
    params: { id },
    query: { locale },
  });

export const getAdminBackupFiles = async () =>
  normalizeAdminBackupInventory(await typedRequest("/admin/backup/files"));

/** One encrypted dump, as a file. */
export const getAdminBackupFile = (id: string): Promise<Blob> =>
  request<Blob>(`/admin/backup/files/${encodeURIComponent(id)}`, {
    asBlob: true,
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

export const deleteAdminBackupFile = (id: string): Promise<void> =>
  typedRequest("/admin/backup/files/{id}", {
    method: "DELETE",
    params: { id },
  });

export const deleteAdminOrphanBackupFile = (filename: string): Promise<void> =>
  typedRequest("/admin/backup/orphans/{filename}", {
    method: "DELETE",
    params: { filename },
  });

/**
 * Replaces the database with a decrypted dump, sent as the file itself so
 * neither the browser nor the API holds it whole.
 */
export const restoreAdminBackup = (dump: File): Promise<void> =>
  request("/admin/backup/restore", {
    method: "POST",
    file: { data: dump, contentType: "application/sql" },
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

export function getAdminCache(filters: {
  domain: Domain;
  search?: string;
  sort?: AdminCacheSort;
  orphans?: boolean;
  page?: number;
  limit?: number;
}) {
  return typedRequest("/admin/cache", {
    query: {
      domain: filters.domain,
      search: filters.search,
      sort: filters.sort,
      orphans: filters.orphans ? "true" : undefined,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
    },
  });
}

export const getAdminCacheItem = (domain: Domain, id: string) =>
  typedRequest("/admin/cache/{domain}/{id}", { params: { domain, id } });

/** Bypasses the cache TTL. */
export const resyncAdminCacheItem = (
  domain: Domain,
  id: string,
): Promise<void> =>
  typedRequest("/admin/cache/{domain}/{id}/resync", {
    method: "POST",
    params: { domain, id },
  });

/** Re-syncs domain items stale for more than 24 hours. */
export const resyncAdminCacheStale = (domain: Domain) =>
  typedRequest("/admin/cache/{domain}/resync-stale", {
    method: "POST",
    params: { domain },
  });

/** Returns 409 when an account still references the item. */
export const deleteAdminCacheItem = (
  domain: Domain,
  id: string,
): Promise<void> =>
  typedRequest("/admin/cache/{domain}/{id}", {
    method: "DELETE",
    params: { domain, id },
  });

export const deleteAdminCacheOrphans = (domain: Domain) =>
  typedRequest("/admin/cache/{domain}/orphans", {
    method: "DELETE",
    params: { domain },
  });

export function getAdminImportRuns(
  filters: {
    source?: string;
    status?: AdminImportStatus;
    from?: string;
    to?: string;
    userId?: string;
    page?: number;
    limit?: number;
  } = {},
) {
  return typedRequest("/admin/imports", {
    query: {
      source: filters.source,
      status: filters.status,
      from: filters.from,
      to: filters.to,
      userId: filters.userId,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
    },
  });
}

export const getAdminImportDetail = (id: string) =>
  typedRequest("/admin/imports/{id}", { params: { id } });

export const getAdminImportSummary = () =>
  typedRequest("/admin/imports/summary");

export const getAdminSecuritySummary = () =>
  typedRequest("/admin/security/summary");

export function getAdminSecurityEvents(
  filters: {
    type?: SecurityEventType;
    identifier?: string;
    page?: number;
    limit?: number;
  } = {},
) {
  return typedRequest("/admin/security", {
    query: {
      type: filters.type,
      identifier: filters.identifier,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
    },
  });
}

export function getAdminReports(
  filters: {
    status?: string;
    page?: number;
    limit?: number;
    reporterId?: string;
  } = {},
) {
  return typedRequest("/admin/reports", {
    query: {
      status: filters.status,
      page: pageParam(filters.page),
      limit: limitParam(filters.limit),
      reporterId: filters.reporterId,
    },
  });
}

export const getAdminReportsSummary = () =>
  typedRequest("/admin/reports/summary");

export const getAdminReportsPendingCount = () =>
  typedRequest("/admin/reports/pending-count");

export const resolveAdminReport = (
  id: string,
  status: ReportResolution,
): Promise<void> =>
  typedRequest("/admin/reports/{id}/resolve", {
    method: "POST",
    params: { id },
    body: { status },
  });

/** Removes the reported content (comment tombstone), notifies its author (DSA art. 17), and resolves the report. */
export const takeDownAdminReport = (
  id: string,
  reason: ModerationReasonBody,
): Promise<void> =>
  typedRequest("/admin/reports/{id}/take-down", {
    method: "POST",
    params: { id },
    body: reason,
  });

/** Deletes a reported list for everyone and notifies its owner (DSA art. 17). */
export const removeAdminReportedList = (
  id: string,
  reason: ModerationReasonBody,
): Promise<void> =>
  typedRequest("/admin/reports/{id}/list-removal", {
    method: "POST",
    params: { id },
    body: reason,
  });

/** Records the decision for a reported list the admin already edited from its page. */
export const recordAdminListEdit = (
  id: string,
  reason: ModerationReasonBody,
): Promise<void> =>
  typedRequest("/admin/reports/{id}/list-edited", {
    method: "POST",
    params: { id },
    body: reason,
  });

/** Photo, bio, display name and suspension measures on a reported profile, in one decision. */
export const takeAdminProfileMeasures = (
  id: string,
  body: ModerationReasonBody & {
    removeAvatar?: boolean;
    clearBio?: boolean;
    displayName?: string;
    suspendUntil?: string;
  },
): Promise<void> =>
  typedRequest("/admin/reports/{id}/profile-measures", {
    method: "POST",
    params: { id },
    body,
  });

export const setAnnouncement = (body: UpdateAnnouncementRequestDto) =>
  typedRequest("/admin/announcement", { method: "PUT", body });

export const clearAnnouncement = (): Promise<void> =>
  typedRequest("/admin/announcement", { method: "DELETE" });
