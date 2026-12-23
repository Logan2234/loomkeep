import { jsonObject } from "../../common/json.util";
import { ensureUserEntitlement } from "../../entitlements/user-entitlement.writer";
import { PrismaService } from "../../prisma/prisma.service";
import type { ExportedUser } from "../data-export.service";

export async function exportAccountRecord(
  prisma: PrismaService,
  userId: string,
  user: ExportedUser,
) {
  const [pendingEmailChange, invitation] = await Promise.all([
    prisma.emailChangeRequest.findFirst({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { newEmail: true, expiresAt: true },
    }),
    prisma.invitation.findFirst({
      where: { redeemedBy: { some: { id: userId } } },
      select: { label: true, createdBy: { select: { displayName: true } } },
    }),
  ]);

  return {
    termsAcceptedAt: user.consent?.acceptedTermsAt?.toISOString() ?? null,
    ageCertifiedAt: user.consent?.certifiedAgeAt?.toISOString() ?? null,
    newsletterOptInAt: user.consent?.newsletterOptInAt?.toISOString() ?? null,
    newsletterOptOutAt: user.consent?.newsletterOptOutAt?.toISOString() ?? null,
    lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
    suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
    equippedBadgeKeys: user.equippedBadgeKeys ?? [],
    acquisitionSourceOther: user.onboarding?.acquisitionSourceOther ?? null,
    avatar: user.avatarImage
      ? {
          mimeType: user.avatarImage.mimeType,
          base64: Buffer.from(user.avatarImage.data).toString("base64"),
        }
      : null,
    pendingEmailChange: pendingEmailChange
      ? {
          newEmail: pendingEmailChange.newEmail,
          expiresAt: pendingEmailChange.expiresAt.toISOString(),
        }
      : null,
    invitation: invitation
      ? {
          label: invitation.label,
          invitedBy: invitation.createdBy?.displayName ?? null,
        }
      : null,
    passwordlessEnabled: user.mfa?.passwordlessEnabled ?? false,
    deletionScheduledFor: user.deletionScheduledFor?.toISOString() ?? null,
    deletionReason: user.deletionReason,
  };
}

export async function exportSecurityEvents(
  prisma: PrismaService,
  userId: string,
  email: string,
) {
  const securityEventRows = await prisma.securityEvent.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return securityEventRows.map((s) => ({
    type: s.type,
    identifier: s.identifier ?? email,
    detail: s.detail,
    userAgent: s.userAgent,
    ip: s.ip,
    createdAt: s.createdAt.toISOString(),
  }));
}

export async function exportDevices(prisma: PrismaService, userId: string) {
  const deviceRows = await prisma.userDevice.findMany({
    where: { userId },
    orderBy: { firstSeenAt: "asc" },
  });

  return deviceRows.map((d) => ({
    deviceKey: d.deviceKey,
    userAgent: d.userAgent,
    firstSeenAt: d.firstSeenAt.toISOString(),
    lastSeenAt: d.lastSeenAt.toISOString(),
  }));
}

export async function exportVisibilitySettings(
  prisma: PrismaService,
  userId: string,
) {
  const visibilitySettingRows = await prisma.visibilitySetting.findMany({
    where: { userId },
  });

  return visibilitySettingRows.map((v) => ({
    domain: v.domain,
    facet: v.facet,
    audience: v.audience,
  }));
}

export async function exportEntitlement(prisma: PrismaService, userId: string) {
  const entitlementRow = await ensureUserEntitlement(prisma, userId);

  return {
    plan: entitlementRow.plan,
    source: entitlementRow.source,
    grantedAt: entitlementRow.grantedAt?.toISOString() ?? null,
    expiresAt: entitlementRow.expiresAt?.toISOString() ?? null,
    overrides: jsonObject(entitlementRow.overrides),
  };
}

export async function exportSubscriptions(
  prisma: PrismaService,
  userId: string,
) {
  const subscriptionRows = await prisma.subscription.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return subscriptionRows.map((s) => ({
    provider: s.provider,
    status: s.status,
    currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: s.cancelAtPeriodEnd,
    canceledAt: s.canceledAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));
}

export async function exportSubscriptionPrices(
  prisma: PrismaService,
  userId: string,
) {
  const subscriptionPriceRows = await prisma.userSubscriptionPrice.findMany({
    where: { userId },
    orderBy: { providerId: "asc" },
  });

  return subscriptionPriceRows.map((p) => ({
    providerId: p.providerId,
    amountMinor: p.amountMinor,
    currency: p.currency,
    updatedAt: p.updatedAt.toISOString(),
  }));
}

// Field by field: the key hash, the passkey's public key and the push endpoint
// are credentials, not personal data to hand over.
export async function exportApiKeys(prisma: PrismaService, userId: string) {
  const apiKeyRows = await prisma.apiKey.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      name: true,
      suffix: true,
      scopes: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });

  return apiKeyRows.map((key) => ({
    name: key.name,
    suffix: key.suffix,
    scopes: key.scopes,
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    expiresAt: key.expiresAt?.toISOString() ?? null,
  }));
}

export async function exportPasskeys(prisma: PrismaService, userId: string) {
  const passkeyRows = await prisma.webauthnCredential.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      name: true,
      deviceType: true,
      createdAt: true,
      lastUsedAt: true,
    },
  });

  return passkeyRows.map((passkey) => ({
    name: passkey.name,
    deviceType: passkey.deviceType,
    createdAt: passkey.createdAt.toISOString(),
    lastUsedAt: passkey.lastUsedAt?.toISOString() ?? null,
  }));
}

export async function exportPushSubscriptions(
  prisma: PrismaService,
  userId: string,
) {
  const pushRows = await prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { userAgent: true, createdAt: true },
  });

  return pushRows.map((subscription) => ({
    userAgent: subscription.userAgent,
    createdAt: subscription.createdAt.toISOString(),
  }));
}

export async function exportSessions(prisma: PrismaService, userId: string) {
  const sessionRows = await prisma.refreshToken.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      userAgent: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });

  return sessionRows.map((session) => ({
    userAgent: session.userAgent,
    createdAt: session.createdAt.toISOString(),
    lastUsedAt: session.lastUsedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
  }));
}
