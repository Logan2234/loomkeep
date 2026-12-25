import {
  type AdminUserFilter,
  ADMIN_USER_FILTERS,
} from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import { DAY_MS } from "../common/date.util";
import { textMatch, userNameMatches } from "../users/user.queries";

/** An account unseen for this long is "inactive" in the users filter. */
const INACTIVE_AFTER_MS = 90 * DAY_MS;

/** A session used within this window counts as active in the users filter. */
const ACTIVE_SESSION_WINDOW_MS = DAY_MS;

/** The accounts table's filters, as the query string gives them. */
export interface AdminUserQuery {
  search?: string;
  filter?: string;
  createdFrom?: string;
  createdTo?: string;
  activeFrom?: string;
  activeTo?: string;
  mfa?: string;
  newsletter?: string;
  push?: string;
  session?: string;
  domain?: string;
}

/** An admin also finds an account by its address, which members never can. */
export function accountMatches(text: string): Prisma.UserWhereInput[] {
  return [{ email: textMatch(text) }, ...userNameMatches(text)];
}

export function adminUserWhere({
  search,
  filter,
  createdFrom,
  createdTo,
  activeFrom,
  activeTo,
  mfa,
  newsletter,
  push,
  session,
  domain,
}: AdminUserQuery): Prisma.UserWhereInput {
  const q = search?.trim();
  const activeFilter = ADMIN_USER_FILTERS.includes(filter as AdminUserFilter)
    ? (filter as AdminUserFilter)
    : "all";

  const where: Prisma.UserWhereInput = {
    ...(q ? { OR: accountMatches(q) } : {}),
    ...(activeFilter === "admin" ? { role: "ADMIN" as const } : {}),
    ...(activeFilter === "unverified" ? { emailVerified: false } : {}),
    ...(activeFilter === "never" ? { lastActiveAt: null } : {}),
    ...(activeFilter === "premium"
      ? { entitlement: { is: { plan: "PREMIUM" as const } } }
      : {}),
    ...(activeFilter === "deletion"
      ? { deletionScheduledFor: { not: null } }
      : {}),
    ...(activeFilter === "suspended"
      ? { suspendedUntil: { gt: new Date() } }
      : {}),
    // No onboarding row at all counts as not onboarded.
    ...(activeFilter === "onboarding"
      ? { NOT: { onboarding: { onboardedAt: { not: null } } } }
      : {}),
    ...(activeFilter === "inactive"
      ? { lastActiveAt: { lt: new Date(Date.now() - INACTIVE_AFTER_MS) } }
      : {}),
    ...(Object.values(Domain).includes(domain as Domain)
      ? { enabledDomains: { has: domain as Domain } }
      : {}),
  };

  const createdRange = dateRange(createdFrom, createdTo);
  if (createdRange) where.createdAt = createdRange;

  const activeRange = dateRange(activeFrom, activeTo);

  if (activeRange) {
    if (activeFilter === "never" || activeFilter === "inactive") {
      where.AND = [
        { lastActiveAt: where.lastActiveAt },
        { lastActiveAt: activeRange },
      ];
      delete where.lastActiveAt;
    } else {
      where.lastActiveAt = activeRange;
    }
  }

  const codeFactor = {
    mfa: { is: { OR: [{ totpEnabled: true }, { emailEnabled: true }] } },
  } satisfies Prisma.UserWhereInput;

  if (mfa === "yes") {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { OR: [codeFactor, { webauthnCredentials: { some: {} } }] },
    ];
  } else if (mfa === "no") {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { NOT: codeFactor },
    ];
    where.webauthnCredentials = { none: {} };
  }

  if (newsletter === "yes" || newsletter === "no") {
    where.preferences = { notifyNewsletter: newsletter === "yes" };
  }

  if (push === "yes") where.pushSubscriptions = { some: {} };
  if (push === "no") where.pushSubscriptions = { none: {} };

  if (session === "yes" || session === "no") {
    // A refresh token lives 30 days, so "not expired" would keep accounts
    // that left weeks ago: a session counts as active when it was used
    // recently (same 24h window as the "active accounts" KPI).
    const now = Date.now();
    const activeSession = {
      expiresAt: { gt: new Date(now) },
      lastUsedAt: { gte: new Date(now - ACTIVE_SESSION_WINDOW_MS) },
    };
    where.refreshTokens =
      session === "yes" ? { some: activeSession } : { none: activeSession };
  }

  return where;
}

function dateRange(
  from?: string,
  to?: string,
): Prisma.DateTimeFilter | undefined {
  const start = from ? new Date(from) : undefined;
  const end = to ? new Date(to) : undefined;
  const gte = start && !Number.isNaN(start.getTime()) ? start : undefined;
  const lt = end && !Number.isNaN(end.getTime()) ? end : undefined;
  return gte || lt
    ? { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) }
    : undefined;
}
