import type { PrismaService } from "../prisma/prisma.service";
import { foundedPercent, medianResolutionHours } from "./report-figures.util";

/** The queue's own figures, over every report ever filed. */
export async function reportFigures(prisma: PrismaService) {
  const [pending, resolved, dismissed, closed] = await Promise.all([
    prisma.report.count({ where: { status: "PENDING" } }),
    prisma.report.count({ where: { status: "RESOLVED" } }),
    prisma.report.count({ where: { status: "DISMISSED" } }),
    prisma.report.findMany({
      where: { resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);

  return {
    pending,
    resolved,
    dismissed,
    medianResolutionHours: medianResolutionHours(
      closed.map((r) => ({
        createdAt: r.createdAt,
        // Narrowed by the `not: null` filter above.
        resolvedAt: r.resolvedAt as Date,
      })),
    ),
    foundedPercent: foundedPercent(resolved, dismissed),
  };
}
