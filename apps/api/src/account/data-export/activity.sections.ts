import type { SavedViewDomain } from "@loomkeep/shared/contracts";
import { jsonObject } from "../../common/json.util";
import { PrismaService } from "../../prisma/prisma.service";
import type { SavedViewFiltersResponseDto } from "../../saved-views/dto/saved-view.dto";
import type { DataExportLoanResponseDto } from "../../users/dto/data-export/data-export-loan-response.dto";

export async function exportNotifications(
  prisma: PrismaService,
  userId: string,
) {
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return notifications.map((n) => ({
    type: n.type,
    title: n.title,
    body: n.body,
    url: n.url,
    data: jsonObject(n.data),
    createdAt: n.createdAt.toISOString(),
    readAt: n.readAt?.toISOString() ?? null,
  }));
}

export async function exportActivity(prisma: PrismaService, userId: string) {
  const activityRows = await prisma.activityEvent.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      type: true,
      domain: true,
      title: true,
      href: true,
      createdAt: true,
    },
  });

  return activityRows.map((event) => ({
    type: event.type,
    domain: event.domain,
    title: event.title,
    href: event.href,
    createdAt: event.createdAt.toISOString(),
  }));
}

export async function exportProgression(prisma: PrismaService, userId: string) {
  const [score, xpRows, achievementRows] = await Promise.all([
    prisma.userScore.findUnique({
      where: { userId },
      select: { xp: true },
    }),
    prisma.xpEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        reason: true,
        amount: true,
        createdAt: true,
        revokedAt: true,
      },
    }),
    prisma.userAchievement.findMany({
      where: { userId },
      orderBy: { unlockedAt: "asc" },
      select: { key: true, unlockedAt: true },
    }),
  ]);

  return {
    xp: score?.xp ?? 0,
    xpEntries: xpRows.map((entry) => ({
      reason: entry.reason,
      amount: entry.amount,
      createdAt: entry.createdAt.toISOString(),
      revokedAt: entry.revokedAt?.toISOString() ?? null,
    })),
    achievements: achievementRows.map((achievement) => ({
      key: achievement.key,
      unlockedAt: achievement.unlockedAt.toISOString(),
    })),
  };
}

export async function exportSessionTimer(
  prisma: PrismaService,
  userId: string,
) {
  const timer = await prisma.sessionTimer.findUnique({
    where: { userId },
    select: {
      domain: true,
      startedAt: true,
      pausedAt: true,
      accumulatedSeconds: true,
      gameEntry: { select: { gameItem: { select: { title: true } } } },
      bookEntry: { select: { bookItem: { select: { title: true } } } },
    },
  });

  return timer
    ? {
        domain: timer.domain,
        title:
          timer.gameEntry?.gameItem.title ??
          timer.bookEntry?.bookItem.title ??
          null,
        startedAt: timer.startedAt.toISOString(),
        pausedAt: timer.pausedAt?.toISOString() ?? null,
        accumulatedSeconds: timer.accumulatedSeconds,
      }
    : null;
}

export async function exportLoans(prisma: PrismaService, userId: string) {
  const loanRows = await prisma.loan.findMany({
    where: {
      OR: [
        { mediaEntry: { userId } },
        { gameEntry: { userId } },
        { bookEntry: { userId } },
        { musicEntry: { userId } },
      ],
    },
    orderBy: { createdAt: "asc" },
    select: {
      direction: true,
      person: true,
      since: true,
      returnedAt: true,
      mediaEntry: { select: { mediaItem: { select: { title: true } } } },
      gameEntry: { select: { gameItem: { select: { title: true } } } },
      bookEntry: { select: { bookItem: { select: { title: true } } } },
      musicEntry: { select: { musicItem: { select: { title: true } } } },
    },
  });

  return loanRows.map((loan) => loanOf(loan));
}

export async function exportReadingGoals(
  prisma: PrismaService,
  userId: string,
) {
  const readingGoalRows = await prisma.readingGoal.findMany({
    where: { userId },
    orderBy: { year: "asc" },
  });

  return readingGoalRows.map((g) => ({
    year: g.year,
    target: g.target,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  }));
}

export async function exportImportRuns(prisma: PrismaService, userId: string) {
  const importRunRows = await prisma.importRun.findMany({
    where: { userId },
    orderBy: { startedAt: "asc" },
  });

  return importRunRows.map((i) => ({
    sourceId: i.sourceId,
    status: i.status,
    itemCount: i.itemCount,
    overwrite: i.overwrite,
    summary: i.summary,
    error: i.error,
    startedAt: i.startedAt.toISOString(),
    finishedAt: i.finishedAt.toISOString(),
  }));
}

export async function exportSavedViews(prisma: PrismaService, userId: string) {
  const savedViewRows = await prisma.savedView.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return savedViewRows.map((v) => ({
    id: v.id,
    name: v.name,
    domain: v.domain as SavedViewDomain,
    filters: v.filters as SavedViewFiltersResponseDto,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
  }));
}

export async function exportStarterSkips(
  prisma: PrismaService,
  userId: string,
) {
  const starterSkipRows = await prisma.starterSkip.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return starterSkipRows.map((skip) => ({
    kind: skip.kind,
    sourceId: skip.sourceId,
    createdAt: skip.createdAt.toISOString(),
  }));
}

export async function exportStarterLots(prisma: PrismaService, userId: string) {
  const starterLotRows = await prisma.starterLot.findMany({
    where: { userId },
    orderBy: { domain: "asc" },
  });

  return starterLotRows.map((lots) => ({
    domain: lots.domain,
    finished: lots.finished,
  }));
}

interface LoanRow {
  direction: DataExportLoanResponseDto["direction"];
  person: string | null;
  since: Date | null;
  returnedAt: Date | null;
  mediaEntry: { mediaItem: { title: string } } | null;
  gameEntry: { gameItem: { title: string } } | null;
  bookEntry: { bookItem: { title: string } } | null;
  musicEntry: { musicItem: { title: string } } | null;
}

function loanOf(loan: LoanRow): DataExportLoanResponseDto {
  const [domain, title] = loan.mediaEntry
    ? (["MEDIA", loan.mediaEntry.mediaItem.title] as const)
    : loan.gameEntry
      ? (["GAMES", loan.gameEntry.gameItem.title] as const)
      : loan.bookEntry
        ? (["BOOKS", loan.bookEntry.bookItem.title] as const)
        : (["MUSIC", loan.musicEntry?.musicItem.title ?? ""] as const);
  return {
    domain,
    title,
    direction: loan.direction,
    person: loan.person,
    since: loan.since?.toISOString().slice(0, 10) ?? null,
    returnedAt: loan.returnedAt?.toISOString() ?? null,
  };
}
