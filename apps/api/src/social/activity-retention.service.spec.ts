import { vi } from "vitest";
import type { JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { ActivityRetentionService } from "./activity-retention.service";

describe("ActivityRetentionService.purge", () => {
  it("drops the episode-watched events older than two years, and nothing else", async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const service = new ActivityRetentionService(
      { activityEvent: { deleteMany } } as unknown as PrismaService,
      {} as JobRunService,
    );

    const purged = await service.purge(new Date("2026-12-22T07:15:00Z"));

    expect(purged).toBe(3);
    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        type: "PROGRESS",
        domain: "MEDIA",
        level: "EPISODE",
        createdAt: { lt: new Date("2024-12-22T07:15:00Z") },
      },
    });
  });
});
