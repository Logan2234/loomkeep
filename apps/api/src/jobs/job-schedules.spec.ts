import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import "reflect-metadata";
import { describe, expect, it } from "vitest";

// A running job keeps one pooled connection for its lock (JobLockService) and
// needs another for its queries. Jobs starting together on the whole pool wait
// for each other forever, and every request waits behind them.
const PG_POOL_SIZE = 10;
/** Left to requests and to the running jobs' own queries. */
const FREE_CONNECTIONS = 4;

const SRC = resolve(__dirname, "..");

// The parser @nestjs/schedule runs the jobs with, which isn't our dependency.
const { CronTime } = createRequire(require.resolve("@nestjs/schedule"))(
  "cron",
) as {
  CronTime: new (
    expression: string,
    timeZone: string,
  ) => { getNextDateFrom(from: Date | DateTime): DateTime };
};
type DateTime = { toMillis(): number; toFormat(format: string): string };

async function cronExpressions(): Promise<string[]> {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(
    (file) =>
      file.endsWith(".service.ts") &&
      readFileSync(join(SRC, file), "utf8").includes("@Cron("),
  );
  const expressions: string[] = [];

  for (const file of files) {
    const exported = (await import(
      pathToFileURL(join(SRC, file)).href
    )) as Record<string, unknown>;

    for (const value of Object.values(exported)) {
      if (typeof value !== "function" || !value.prototype) continue;

      for (const name of Object.getOwnPropertyNames(value.prototype)) {
        const method = Object.getOwnPropertyDescriptor(value.prototype, name)
          ?.value as unknown;
        if (typeof method !== "function") continue;
        const options = Reflect.getMetadata("SCHEDULE_CRON_OPTIONS", method) as
          { cronTime: string } | undefined;
        if (options) expressions.push(options.cronTime);
      }
    }
  }

  return expressions;
}

describe("job schedules", () => {
  it("never start so many jobs at once that they exhaust the connection pool", async () => {
    const expressions = await cronExpressions();
    expect(expressions.length).toBeGreaterThan(10);

    const dayStart = new Date("2027-01-04T00:00:00Z");
    const dayEnd = new Date("2027-01-05T00:00:00Z");
    const starts = new Map<string, number>();

    for (const expression of expressions) {
      const cronTime = new CronTime(expression, "UTC");
      let next = cronTime.getNextDateFrom(new Date(dayStart.getTime() - 1000));

      while (next.toMillis() < dayEnd.getTime()) {
        const at = next.toFormat("HH:mm:ss");
        starts.set(at, (starts.get(at) ?? 0) + 1);
        next = cronTime.getNextDateFrom(next);
      }
    }

    const crowded = [...starts].filter(
      ([, count]) => count > PG_POOL_SIZE - FREE_CONNECTIONS,
    );
    expect(crowded).toEqual([]);
  });
});
