import { EventEmitter } from "node:events";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough, Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { vi, type Mock } from "vitest";
import { JOB_SKIPPED, type JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { BackupService } from "./backup.service";

const spawnMock = vi.fn();

vi.mock("node:child_process", () => ({
  spawn: (...args: unknown[]) => spawnMock(...args),
}));

class FakeChildProcess extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  stdin = new PassThrough();
  kill = vi.fn();
}

/** Registers the next spawn() call to succeed immediately with exit code 0. */
function mockNextSpawnSuccess(): FakeChildProcess {
  return mockNextSpawnExit(0);
}

/** Registers the next spawn() call to exit with `code` once its stdout is drained. */
function mockNextSpawnExit(code: number): FakeChildProcess {
  const child = new FakeChildProcess();
  spawnMock.mockImplementationOnce(() => {
    queueMicrotask(() => child.emit("close", code));
    return child;
  });
  return child;
}

/** Fakes `pg_dump | age`: age's stdout is what lands on disk. */
function mockDumpPipeline(encrypted: string, dumpExit = 0) {
  const dump = mockNextSpawnExit(dumpExit);
  const age = mockNextSpawnSuccess();
  dump.stdout.end("dump");
  age.stdin.resume();
  age.stdout.end(encrypted);
  return { dump, age };
}

describe("BackupService file consistency", () => {
  let backupDir: string;
  const previousDir = process.env.BACKUP_DIR;
  const previousDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(async () => {
    backupDir = await mkdtemp(join(tmpdir(), "loomkeep-backup-test-"));
    process.env.BACKUP_DIR = backupDir;
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/db";
    spawnMock.mockReset();
  });

  afterEach(async () => {
    const { rm } = await import("node:fs/promises");
    await rm(backupDir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.BACKUP_DIR;
    else process.env.BACKUP_DIR = previousDir;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  });

  function makeBackupService() {
    const prisma = {
      backupFile: {
        create: vi.fn(),
        delete: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;
    const jobRuns = {
      record: vi.fn((_key, action: () => Promise<unknown>) => action()),
    } as unknown as JobRunService;
    const config = {
      get: vi.fn().mockReturnValue("age1test"),
    } as never;
    return { service: new BackupService(prisma, jobRuns, config), prisma };
  }

  /** A dump as pg_dump ends it. */
  const completeDump = () =>
    Readable.from(["SELECT 1;\n", "-- PostgreSQL database dump complete\n"]);

  const backupRow = ({
    data,
  }: {
    data: { filename: string; sizeBytes: bigint };
  }) => ({ id: "row", ...data, createdAt: new Date() });

  // A restore replaced the database in place, from a dump held in memory:
  // a truncated file left it half emptied, with nothing to go back to
  // (audit 2026-11-17, INF-14).
  it("takes a safety dump, then restores the stream in one transaction", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("safety");
    mockNextSpawnSuccess(); // psql
    mockNextSpawnSuccess(); // prisma migrate deploy
    (prisma.backupFile.create as Mock).mockImplementation(backupRow);

    await service.restore(completeDump());

    expect(spawnMock.mock.calls.map((call) => call[0])).toEqual([
      "pg_dump",
      "age",
      "psql",
      "node_modules/.bin/prisma",
    ]);
    const psqlArgs: string[] = spawnMock.mock.calls[2][1];
    expect(psqlArgs).toContain("--single-transaction");
    const uploaded = psqlArgs[psqlArgs.indexOf("--file") + 1];
    // The plain upload, read by psql, is gone once the restore is done.
    await expect(readFile(uploaded)).rejects.toThrow();
    const [kept] = await readdir(backupDir);
    expect(kept).toMatch(/^loomkeep-pre-restore-.*\.sql\.age$/);
    expect(await readFile(join(backupDir, kept), "utf8")).toBe("safety");
    expect(prisma.backupFile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ filename: kept }),
    });
  });

  it("never restores without its safety dump", async () => {
    const { service } = makeBackupService();
    mockDumpPipeline("truncated", 1);

    await expect(service.restore(completeDump())).rejects.toThrow();
    expect(spawnMock.mock.calls.map((call) => call[0])).not.toContain("psql");
  });

  // A file cut short inside a COPY block loads half a table without an
  // error: psql's single transaction then commits it.
  it("refuses a dump that doesn't end as pg_dump ends one, before psql", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("safety");
    (prisma.backupFile.create as Mock).mockImplementation(backupRow);

    await expect(
      service.restore(Readable.from(["COPY t (x) FROM stdin;\n7\n"])),
    ).rejects.toMatchObject({ code: "admin.backup_incomplete" });
    expect(spawnMock.mock.calls.map((call) => call[0])).not.toContain("psql");
    // Its safety dump is kept all the same.
    expect(prisma.backupFile.create).toHaveBeenCalledOnce();
  });

  it("keeps the safety dump of a restore that failed", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("safety");
    mockNextSpawnExit(3); // psql
    (prisma.backupFile.create as Mock).mockImplementation(backupRow);

    await expect(service.restore(completeDump())).rejects.toThrow();
    expect(prisma.backupFile.create).toHaveBeenCalledOnce();
  });

  it("keeps only the latest safety dump, outside the nightly rotation", async () => {
    const { service, prisma } = makeBackupService();
    const older = "loomkeep-pre-restore-2026-09-20-12-00-00-0a1b2c3d.sql.age";
    await writeFile(join(backupDir, older), "older");
    (prisma.backupFile.findMany as Mock).mockResolvedValueOnce([
      { id: "older", filename: older },
    ]);
    mockDumpPipeline("safety");
    mockNextSpawnSuccess(); // psql
    mockNextSpawnSuccess(); // prisma migrate deploy
    (prisma.backupFile.create as Mock).mockImplementation(backupRow);

    await service.restore(completeDump());

    expect(prisma.backupFile.delete).toHaveBeenCalledWith({
      where: { id: "older" },
    });
    const files = await readdir(backupDir);
    expect(files).toHaveLength(1);
    expect(files[0]).not.toBe(older);
  });

  it("leaves safety dumps out of the nightly rotation", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("nightly");
    (prisma.backupFile.create as Mock).mockImplementation(backupRow);

    await service.runScheduled();

    expect(prisma.backupFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          NOT: { filename: { startsWith: "loomkeep-pre-restore-" } },
        },
        skip: 7,
      }),
    );
  });

  it("streams a backup for download instead of reading it whole", async () => {
    const { service, prisma } = makeBackupService();
    const filename = "loomkeep-2026-09-23-12-00-00.sql.age";
    await writeFile(join(backupDir, filename), "encrypted");
    (prisma.backupFile.findUnique as Mock).mockResolvedValue({
      id: "backup-1",
      filename,
    });

    const file = await service.openFile("backup-1");

    expect(file.filename).toBe(filename);
    expect(await text(file.stream)).toBe("encrypted");
  });

  it("removes the encrypted file when saving its database row fails", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("encrypted");
    (prisma.backupFile.create as Mock).mockRejectedValue(new Error("db down"));

    await expect(service.runScheduled()).rejects.toThrow("db down");
    expect(await readdir(backupDir)).toEqual([]);
  });

  it("streams pg_dump through age to disk and records the file's size", async () => {
    const { service, prisma } = makeBackupService();
    const { dump, age } = mockDumpPipeline(
      "-----BEGIN AGE ENCRYPTED FILE-----",
    );
    (prisma.backupFile.create as Mock).mockImplementation(
      ({ data }: { data: { filename: string; sizeBytes: bigint } }) => ({
        id: "b1",
        ...data,
        createdAt: new Date(),
      }),
    );
    const piped: string[] = [];
    age.stdin.on("data", (chunk: Buffer) => piped.push(chunk.toString()));

    const file = await service.runScheduled();
    if (file === JOB_SKIPPED) throw new Error("the backup was skipped");

    expect(spawnMock.mock.calls.map((call) => call[0])).toEqual([
      "pg_dump",
      "age",
    ]);
    expect(piped.join("")).toBe("dump");
    expect(dump.kill).not.toHaveBeenCalled();
    expect(file.sizeBytes).toBe(34);
    expect(await readdir(backupDir)).toEqual([file.filename]);
    expect(await readFile(join(backupDir, file.filename), "utf8")).toBe(
      "-----BEGIN AGE ENCRYPTED FILE-----",
    );
  });

  it("removes the partial file when pg_dump fails mid-stream", async () => {
    const { service, prisma } = makeBackupService();
    mockDumpPipeline("truncated", 1);

    await expect(service.runScheduled()).rejects.toThrow();
    expect(prisma.backupFile.create).not.toHaveBeenCalled();
    expect(await readdir(backupDir)).toEqual([]);
  });

  it("restores a staged file if deleting its database row fails", async () => {
    const { service, prisma } = makeBackupService();
    const filename = "loomkeep-2026-09-23-12-00-00.sql.age";
    await writeFile(join(backupDir, filename), "encrypted");
    (prisma.backupFile.findUnique as Mock).mockResolvedValue({
      id: "backup-1",
      filename,
    });
    (prisma.backupFile.delete as Mock).mockRejectedValue(new Error("db down"));

    await expect(service.deleteFile("backup-1")).rejects.toThrow("db down");
    expect(await readFile(join(backupDir, filename), "utf8")).toBe("encrypted");
  });

  it("removes a missing-file row and reports orphaned encrypted files", async () => {
    const { service, prisma } = makeBackupService();
    const orphan = "loomkeep-2026-09-23-12-00-00.sql.age";
    await writeFile(join(backupDir, orphan), "encrypted");
    (prisma.backupFile.findMany as Mock).mockResolvedValueOnce([
      {
        id: "missing-1",
        filename: "loomkeep-2026-09-22-12-00-00.sql.age",
        sizeBytes: 10n,
        createdAt: new Date("2026-09-22T12:00:00Z"),
      },
    ]);

    const inventory = await service.listFiles();

    expect(prisma.backupFile.delete).toHaveBeenCalledWith({
      where: { id: "missing-1" },
    });
    expect(inventory.files).toEqual([]);
    expect(inventory.orphans).toEqual([
      expect.objectContaining({ filename: orphan, sizeBytes: 9 }),
    ]);
  });

  it("keeps missing metadata visible when automatic cleanup fails", async () => {
    const { service, prisma } = makeBackupService();
    const row = {
      id: "missing-1",
      filename: "loomkeep-2026-09-22-12-00-00.sql.age",
      sizeBytes: 10n,
      createdAt: new Date("2026-09-22T12:00:00Z"),
    };
    (prisma.backupFile.findMany as Mock).mockResolvedValueOnce([row]);
    (prisma.backupFile.delete as Mock).mockRejectedValue(new Error("db down"));

    const inventory = await service.listFiles();

    expect(inventory.files).toEqual([
      expect.objectContaining({ id: row.id, status: "MISSING" }),
    ]);
  });

  it("only deletes an unregistered orphan after an explicit request", async () => {
    const { service, prisma } = makeBackupService();
    const filename = "loomkeep-2026-09-23-12-00-00.sql.age";
    await writeFile(join(backupDir, filename), "encrypted");

    await service.listFiles();
    expect(await readdir(backupDir)).toEqual([filename]);

    (prisma.backupFile.findFirst as Mock).mockResolvedValueOnce({
      id: "registered",
    });
    await expect(service.deleteOrphanFile(filename)).rejects.toThrow();
    expect(await readdir(backupDir)).toEqual([filename]);

    await service.deleteOrphanFile(filename);
    expect(await readdir(backupDir)).toEqual([]);
  });
});
