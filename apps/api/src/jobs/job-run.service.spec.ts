import type { SchedulerRegistry } from "@nestjs/schedule";
import { afterEach, vi, type Mock } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { JobAlertService } from "./job-alert.service";
import { HOST_JOB_KEYS, JOB_KEYS } from "./job-keys";
import type { JobLockService } from "./job-lock.service";
import { JOB_SKIPPED, JobRunService } from "./job-run.service";

function makeService(
  previousStatus?: "SUCCESS" | "FAILURE",
  { heldElsewhere = false } = {},
) {
  const prisma = {
    jobRun: {
      create: vi.fn().mockResolvedValue(undefined),
      findFirst: vi
        .fn()
        .mockResolvedValue(previousStatus ? { status: previousStatus } : null),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue(undefined),
    },
  };
  const alerts = {
    jobFailed: vi.fn().mockResolvedValue(undefined),
    jobRecovered: vi.fn().mockResolvedValue(undefined),
  };

  const scheduler = { getCronJobs: vi.fn().mockReturnValue(new Map()) };
  const lock = {
    runExclusive: vi.fn(async (_key: string, fn: () => Promise<unknown>) =>
      heldElsewhere ? { ran: false } : { ran: true, value: await fn() },
    ),
  };
  return {
    scheduler,
    service: new JobRunService(
      prisma as unknown as PrismaService,
      alerts as unknown as JobAlertService,
      scheduler as unknown as SchedulerRegistry,
      lock as unknown as JobLockService,
    ),
    prisma,
    alerts,
  };
}

describe("JobRunService.record — Healthchecks.io ping", () => {
  const ENV_VAR = "HEALTHCHECKS_BACKUP_URL";
  const PING_URL = "https://hc-ping.com/some-uuid";
  let fetchMock: Mock;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(undefined);
    global.fetch = fetchMock as unknown as typeof fetch;
    delete process.env[ENV_VAR];
  });

  it("pings the plain URL on success", async () => {
    process.env[ENV_VAR] = PING_URL;
    const { service } = makeService();

    await service.record(
      JOB_KEYS.BACKUP,
      async () => "ok",
      () => "summary",
    );

    expect(fetchMock).toHaveBeenCalledWith(
      PING_URL,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("pings the /fail URL on failure, then still rethrows", async () => {
    process.env[ENV_VAR] = PING_URL;
    const { service } = makeService();

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => {
          throw new Error("boom");
        },
        () => "summary",
      ),
    ).rejects.toThrow("boom");

    expect(fetchMock).toHaveBeenCalledWith(
      `${PING_URL}/fail`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("stores a run id and the full stack in JobRun.error on failure", async () => {
    const { service, prisma } = makeService();

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => {
          throw new Error("boom");
        },
        () => "summary",
      ),
    ).rejects.toThrow("boom");

    const data = (prisma.jobRun.create as Mock).mock.calls[0][0].data;
    // "[<8 hex chars>] Error: boom" followed by the rest of the stack trace.
    expect(data.error).toMatch(/^\[[0-9a-f]{8}\] Error: boom\n/);
  });

  it("skips pinging when no URL is configured for the job", async () => {
    const { service } = makeService();

    await service.record(
      JOB_KEYS.BACKUP,
      async () => "ok",
      () => "summary",
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("swallows ping failures without affecting the job's own result", async () => {
    process.env[ENV_VAR] = PING_URL;
    fetchMock.mockRejectedValue(new Error("network down"));
    const { service } = makeService();

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => "ok",
        () => "summary",
      ),
    ).resolves.toBe("ok");
  });
});

describe("JobRunService.record — run history", () => {
  it("persists a successful run and prunes only that job's old rows", async () => {
    const { service, prisma } = makeService();
    prisma.jobRun.findMany.mockResolvedValue([{ id: "old-1" }]);

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => "completed",
        (result) => `Backup ${result}`,
      ),
    ).resolves.toBe("completed");

    expect(prisma.jobRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        jobKey: JOB_KEYS.BACKUP,
        status: "SUCCESS",
        summary: "Backup completed",
        startedAt: expect.any(Date),
        finishedAt: expect.any(Date),
      }),
    });
    expect(prisma.jobRun.findMany).toHaveBeenCalledWith({
      where: { jobKey: JOB_KEYS.BACKUP },
      orderBy: { startedAt: "desc" },
      skip: 50,
      select: { id: true },
    });
    expect(prisma.jobRun.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["old-1"] } },
    });
  });

  it("persists a failed run and rethrows the original error", async () => {
    const { service, prisma } = makeService();
    const failure = new Error("backup failed");

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => {
          throw failure;
        },
        () => "not reached",
      ),
    ).rejects.toBe(failure);

    expect(prisma.jobRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        jobKey: JOB_KEYS.BACKUP,
        status: "FAILURE",
        error: expect.stringContaining("backup failed"),
      }),
    });
    expect(prisma.jobRun.deleteMany).not.toHaveBeenCalled();
  });
});

describe("JobRunService.record — admin alerts", () => {
  const fail = () => {
    throw new Error("boom");
  };

  it("alerts on the first failure after a success", async () => {
    const { service, alerts } = makeService("SUCCESS");

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => fail(),
        () => "",
      ),
    ).rejects.toThrow("boom");

    expect(alerts.jobFailed).toHaveBeenCalledWith(
      JOB_KEYS.BACKUP,
      expect.objectContaining({ message: "boom" }),
    );
  });

  it("alerts when a job's very first run fails", async () => {
    const { service, alerts } = makeService();

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => fail(),
        () => "",
      ),
    ).rejects.toThrow("boom");

    expect(alerts.jobFailed).toHaveBeenCalledOnce();
  });

  it("stays silent while a job keeps failing", async () => {
    const { service, alerts } = makeService("FAILURE");

    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => fail(),
        () => "",
      ),
    ).rejects.toThrow("boom");

    expect(alerts.jobFailed).not.toHaveBeenCalled();
  });

  it("announces the recovery on the first success after a failure", async () => {
    const { service, alerts } = makeService("FAILURE");

    await service.record(
      JOB_KEYS.BACKUP,
      async () => "ok",
      () => "",
    );

    expect(alerts.jobRecovered).toHaveBeenCalledWith(JOB_KEYS.BACKUP);
  });

  it("stays silent while a job keeps succeeding", async () => {
    const { service, alerts } = makeService("SUCCESS");

    await service.record(
      JOB_KEYS.BACKUP,
      async () => "ok",
      () => "",
    );

    expect(alerts.jobRecovered).not.toHaveBeenCalled();
    expect(alerts.jobFailed).not.toHaveBeenCalled();
  });
});

describe("JobRunService — live scheduler state", () => {
  it("returns all 50 retained runs to the admin page", async () => {
    const { service, prisma } = makeService();
    const startedAt = new Date("2026-10-04T10:00:00Z");
    prisma.jobRun.findMany.mockImplementation(async (args) =>
      args.where.jobKey === JOB_KEYS.BACKUP
        ? Array.from({ length: args.take }, (_, index) => ({
            id: `run-${index}`,
            jobKey: JOB_KEYS.BACKUP,
            startedAt,
            finishedAt: startedAt,
            status: index === 0 ? "FAILURE" : "SUCCESS",
            summary: null,
            error: null,
          }))
        : [],
    );

    const backup = (await service.listJobs()).find(
      (job) => job.key === JOB_KEYS.BACKUP,
    );
    expect(prisma.jobRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobKey: JOB_KEYS.BACKUP },
        take: 50,
      }),
    );
    expect(backup?.runs).toHaveLength(50);
  });

  it("shares active executions until every overlapping run has finished", async () => {
    const { service } = makeService();
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    const first = service.record(
      JOB_KEYS.BACKUP,
      () =>
        new Promise<void>((resolve) => {
          finishFirst = resolve;
        }),
      () => "done",
    );
    const second = service.record(
      JOB_KEYS.BACKUP,
      () =>
        new Promise<void>((resolve) => {
          finishSecond = resolve;
        }),
      () => "done",
    );
    const current = async () =>
      (await service.listJobs()).find((job) => job.key === JOB_KEYS.BACKUP)!;
    expect((await current()).runningSince).toEqual(expect.any(String));
    finishFirst();
    await first;
    expect((await current()).runningSince).toEqual(expect.any(String));
    finishSecond();
    await second;
    expect((await current()).runningSince).toBeNull();
  });

  it("clears the running state after failure", async () => {
    const { service } = makeService();
    await expect(
      service.record(
        JOB_KEYS.BACKUP,
        async () => {
          throw new Error("failed");
        },
        () => "",
      ),
    ).rejects.toThrow("failed");
    expect(
      (await service.listJobs()).find((job) => job.key === JOB_KEYS.BACKUP)
        ?.runningSince,
    ).toBeNull();
  });

  it("returns the scheduler's zone and marks a missed scheduled slot", async () => {
    const { service, prisma, scheduler } = makeService();
    const last = new Date("2026-10-04T10:00:00Z");
    const expected = {
      toMillis: () => Date.now() - 120_000,
      toUTC: () => ({ toISO: () => "2026-10-04T11:00:00Z" }),
    };
    const next = {
      zoneName: "Europe/Paris",
      toUTC: () => ({ toISO: () => "2026-10-04T12:00:00Z" }),
    };
    const cron = {
      nextDate: vi.fn().mockReturnValue(next),
      cronTime: {
        timeZone: "Europe/Paris",
        getNextDateFrom: vi.fn().mockReturnValue(expected),
      },
    };
    scheduler.getCronJobs.mockReturnValue(new Map([[JOB_KEYS.BACKUP, cron]]));
    prisma.jobRun.findMany.mockImplementation(async (args) =>
      args.where.jobKey === JOB_KEYS.BACKUP
        ? [
            {
              id: "run",
              jobKey: JOB_KEYS.BACKUP,
              startedAt: last,
              finishedAt: last,
              status: "SUCCESS",
              summary: null,
              error: null,
            },
          ]
        : [],
    );
    const job = (await service.listJobs()).find(
      (job) => job.key === JOB_KEYS.BACKUP,
    )!;
    expect(job).toMatchObject({
      timeZone: "Europe/Paris",
      nextRunAt: "2026-10-04T12:00:00Z",
      overdueSince: "2026-10-04T11:00:00Z",
      runningSince: null,
    });
    expect(cron.cronTime.getNextDateFrom).toHaveBeenCalledWith(
      last,
      "Europe/Paris",
    );
    let finish!: () => void;
    const pending = service.record(
      JOB_KEYS.BACKUP,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      () => "done",
    );
    expect(
      (await service.listJobs()).find((job) => job.key === JOB_KEYS.BACKUP)
        ?.overdueSince,
    ).toBeNull();
    finish();
    await pending;
  });
});

describe("JobRunService.record — another process holds the job", () => {
  it("runs nothing, records nothing and says it skipped", async () => {
    const { service, prisma, alerts } = makeService("FAILURE", {
      heldElsewhere: true,
    });
    const job = vi.fn().mockResolvedValue("ok");

    await expect(
      service.record(JOB_KEYS.BACKUP, job, () => "summary"),
    ).resolves.toBe(JOB_SKIPPED);

    expect(job).not.toHaveBeenCalled();
    expect(prisma.jobRun.create).not.toHaveBeenCalled();
    expect(alerts.jobRecovered).not.toHaveBeenCalled();
  });
});

describe("JobRunService — jobs the host's cron runs", () => {
  const run = (startedAt: string, status: "SUCCESS" | "FAILURE") => ({
    id: `run-${startedAt}`,
    jobKey: HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT,
    startedAt: new Date(startedAt),
    finishedAt: new Date(startedAt),
    status,
    summary: null,
    error: null,
  });

  function listWith(runs: ReturnType<typeof run>[]) {
    const { service, prisma } = makeService();
    prisma.jobRun.findMany.mockImplementation(async (args) =>
      args.where.jobKey === HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT ? runs : [],
    );
    return service.listJobs();
  }

  afterEach(() => vi.useRealTimers());

  it("lists them after the API's own jobs, flagged as the host's", async () => {
    const jobs = await listWith([]);

    expect(jobs.slice(-2).map((job) => [job.key, job.host])).toEqual([
      [HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT, true],
      [HOST_JOB_KEYS.BACKUP_OFFSITE, true],
    ]);
    expect(jobs.find((job) => job.key === JOB_KEYS.BACKUP)?.host).toBe(false);
  });

  it("marks the catalog import overdue two weeks after its last success", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-20T12:00:00Z") });

    const jobs = await listWith([
      run("2026-12-12T04:00:00Z", "FAILURE"),
      run("2026-12-05T04:00:00Z", "SUCCESS"),
    ]);

    expect(
      jobs.find((job) => job.key === HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT)
        ?.overdueSince,
    ).toBe("2026-12-19T04:00:00.000Z");
  });

  it("leaves a recent import, and one never set up, on time", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-20T12:00:00Z") });

    const recent = await listWith([run("2026-12-13T04:00:00Z", "SUCCESS")]);
    const never = await listWith([]);

    for (const jobs of [recent, never]) {
      expect(
        jobs.find((job) => job.key === HOST_JOB_KEYS.MUSIC_CATALOG_IMPORT)
          ?.overdueSince,
      ).toBeNull();
    }
  });
});
