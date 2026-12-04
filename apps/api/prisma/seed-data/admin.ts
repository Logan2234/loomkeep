import {
  AccountDeletionReason,
  EntitlementSource,
  Plan,
  PrismaClient,
  SecurityEventType,
  UserTokenType,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { hashApiKey } from "../../src/api-keys/api-key-auth.service";
import { generateApiKeySecret } from "../../src/api-keys/api-key-format";
import {
  daysAgo,
  daysFromNow,
  minutesAgo,
  randomInt,
  sha256,
  USER_AGENT,
} from "./helpers";
import type { Users } from "./users";

export async function seedAdmin(
  prisma: PrismaClient,
  users: Users,
): Promise<void> {
  await seedSettings(prisma);
  await seedAccounts(prisma, users);
  await seedOperations(prisma, users);
}

// Social features, messages and gamification are off by default, which would
// hide most of what is seeded. Not in CI, where web-audit scans the stack with
// the defaults.
async function seedSettings(prisma: PrismaClient): Promise<void> {
  if (process.env.CI) return;

  const enabled = {
    socialEnabled: true,
    chatEnabled: true,
    gamificationEnabled: true,
  };
  await prisma.instanceSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...enabled },
    update: enabled,
  });
}

async function seedAccounts(prisma: PrismaClient, users: Users): Promise<void> {
  for (const user of Object.values(users)) {
    await prisma.userDevice.create({
      data: {
        userId: user.id,
        deviceKey: "Chrome sur Windows",
        userAgent: USER_AGENT,
        firstSeenAt: user.createdAt,
      },
    });
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(`seed-refresh-${user.id}`),
        jti: randomUUID(),
        userAgent: USER_AGENT,
        expiresAt: daysFromNow(30),
      },
    });
    await prisma.securityEvent.create({
      data: {
        type: SecurityEventType.USER_REGISTERED,
        userId: user.id,
        identifier: user.email,
        userAgent: USER_AGENT,
        createdAt: user.createdAt,
      },
    });
  }

  await prisma.securityEvent.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({
      type: SecurityEventType.LOGIN_FAILED,
      identifier: i % 3 ? "unknown@example.com" : users.alice.email,
      detail: i % 3 ? "Email inconnu" : "Mot de passe incorrect",
      userAgent: i % 3 ? "curl/8.4.0" : USER_AGENT,
      createdAt: daysAgo(i % 6, 3 + i),
    })),
  });

  // Bob hasn't verified their email yet — a live verification token for them.
  await prisma.userToken.create({
    data: {
      userId: users.bob.id,
      type: UserTokenType.EMAIL_VERIFICATION,
      tokenHash: sha256("seed-email-verification-token-bob"),
      expiresAt: daysFromNow(1),
    },
  });
  await prisma.emailChangeRequest.create({
    data: {
      userId: users.bob.id,
      newEmail: "bob.durand@example.com",
      codeHash: sha256("123456"),
      expiresAt: daysFromNow(0.01),
    },
  });

  await prisma.userEntitlement.createMany({
    data: [
      {
        userId: users.logan.id,
        plan: Plan.PREMIUM,
        source: EntitlementSource.ADMIN_GRANT,
        grantedAt: daysAgo(400),
      },
      {
        userId: users.emma.id,
        plan: Plan.PREMIUM,
        source: EntitlementSource.BETA_TESTER,
        grantedAt: daysAgo(150),
        expiresAt: daysFromNow(90),
      },
    ],
  });

  const invitations = [
    { label: "Famille", maxUses: 5, useCount: 1, days: 12, expiresIn: 18 },
    { email: "invite@example.com", days: 3, expiresIn: 4 },
    { label: "Club de lecture", maxUses: 10, days: 60, expiresIn: -30 },
    { label: "Lien partagé par erreur", days: 20, expiresIn: 10, revoked: 19 },
  ];

  for (const [index, invitation] of invitations.entries()) {
    const { label, email, maxUses, useCount, days, expiresIn, revoked } =
      invitation;
    const row = await prisma.invitation.create({
      data: {
        tokenHash: sha256(`seed-invitation-${index}`),
        createdById: users.logan.id,
        label,
        email,
        maxUses,
        useCount,
        createdAt: daysAgo(days),
        tokenIssuedAt: daysAgo(days),
        expiresAt: daysFromNow(expiresIn),
        emailedAt: email ? daysAgo(days) : undefined,
        revokedAt: revoked ? daysAgo(revoked) : undefined,
      },
    });

    if (useCount) {
      await prisma.user.update({
        where: { id: users.ines.id },
        data: { invitationId: row.id },
      });
    }
  }

  // The secrets are thrown away: these keys only fill the settings page.
  for (const [name, scopes, used] of [
    ["Tableau de bord maison", ["library:read", "calendar:read"], 1],
    ["Script d'export", ["export:read"], undefined],
  ] as const) {
    const secret = generateApiKeySecret();
    await prisma.apiKey.create({
      data: {
        userId: users.logan.id,
        name,
        tokenHash: hashApiKey(secret),
        suffix: secret.slice(-4),
        scopes: [...scopes],
        createdAt: daysAgo(50),
        expiresAt: daysFromNow(300),
        lastUsedAt: used === undefined ? undefined : minutesAgo(used * 90),
      },
    });
  }

  await prisma.accountDeletionFeedback.createMany({
    data: [
      { reason: AccountDeletionReason.NOT_USING, deletedAt: daysAgo(130) },
      { reason: AccountDeletionReason.MISSING_FEATURE, deletedAt: daysAgo(80) },
      { reason: AccountDeletionReason.NOT_USING, deletedAt: daysAgo(31) },
      { reason: null, deletedAt: daysAgo(6) },
    ],
  });
}

async function seedOperations(
  prisma: PrismaClient,
  users: Users,
): Promise<void> {
  const jobs = [
    ["notifications.scan", "3 notification(s) créée(s)", 6],
    ["media.refreshStale", "2 média(s) rafraîchi(s)", 5],
    ["games.refreshStale", "1 jeu(x) rafraîchi(s)", 4],
    ["backup.run", "Sauvegarde créée", 3],
  ] as const;

  await prisma.jobRun.createMany({
    data: Array.from({ length: 7 }, (_, day) =>
      jobs.map(([jobKey, summary, hour]) => {
        const startedAt = daysAgo(day + 1, hour);
        const failed = jobKey === "backup.run" && day === 2;
        return {
          jobKey,
          startedAt,
          finishedAt: new Date(startedAt.getTime() + randomInt(4, 160) * 1000),
          status: failed ? ("FAILURE" as const) : ("SUCCESS" as const),
          summary: failed ? null : summary,
          error: failed ? "ENOSPC: no space left on device" : null,
        };
      }),
    ).flat(),
  });

  await prisma.backupFile.createMany({
    data: [1, 2, 4, 5, 6].map((day) => ({
      filename: `loomkeep-${daysAgo(day).toISOString().slice(0, 10)}.sql.gz`,
      sizeBytes: BigInt(4_700_000 - day * 31_000),
      createdAt: daysAgo(day, 3),
    })),
  });

  await prisma.newsletterSend.createMany({
    data: [
      ["Imports Trakt & Simkl", 98, 125],
      ["Messages entre amis", 112, 64],
      ["Minuteur de session", 128, 17],
    ].map(([title, recipientCount, days], index) => ({
      quackbackChangelogId: `seed-changelog-${index + 1}`,
      title: String(title),
      recipientCount: Number(recipientCount),
      sentAt: daysAgo(Number(days), 9),
    })),
  });

  // The provider keys must match what QuotaTrackerService writes, or the
  // /admin/stats row falls back to the raw string instead of its label.
  // The audit stack's API runs before the seed and may have counted today.
  await prisma.apiCallCounter.createMany({
    skipDuplicates: true,
    data: Array.from({ length: 30 }, (_, day) =>
      (
        [
          ["tmdb", 120, 320],
          ["igdb", 5, 60],
          ["openLibrary", 2, 40],
          ["musicbrainz", 1, 25],
        ] as const
      ).map(([provider, min, max]) => ({
        provider,
        day: new Date(daysAgo(day).toISOString().slice(0, 10)),
        count: randomInt(min, max),
      })),
    ).flat(),
  });

  await prisma.importRun.createMany({
    data: (
      [
        [users.alice.id, "tvtime", "SUCCESS", 42, 300],
        [users.logan.id, "trakt", "SUCCESS", 187, 200],
        [users.emma.id, "goodreads", "SUCCESS", 64, 150],
        [users.david.id, "steam", "FAILURE", 0, 100],
      ] as const
    ).map(([userId, sourceId, status, itemCount, days]) => ({
      userId,
      sourceId,
      status,
      itemCount,
      overwrite: false,
      summary:
        status === "SUCCESS"
          ? `${itemCount} élément(s) importé(s)`
          : "Profil Steam privé",
      startedAt: daysAgo(days, 10),
      finishedAt: daysAgo(days, 10, 2),
    })),
  });

  await prisma.instancePing.createMany({
    data: Array.from({ length: 14 }, (_, i) => ({
      instanceId: `seed-instance-${i + 1}`,
      version: i % 4 ? "1.16.0" : "1.15.0",
      firstSeenAt: daysAgo(5 + i * 9),
      lastSeenAt: daysAgo(i % 5),
    })),
  });
}
