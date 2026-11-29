import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { prismaWrites, sourceFiles } from "../test-utils/prisma-writes";

// Postgres triggers keep these columns equal to what the rows they count say
// (docs/adr/0006-progress-counters-by-trigger.md), or to what their own row
// says. A write from the app would race the trigger and leave a wrong
// value, without an error.
const TRIGGER_COLUMNS: Record<string, string[]> = {
  // activity_event_targets derives them from targetType/targetId
  // (docs/adr/0014-work-target-hub.md).
  activityEvent: ["workType", "listId"],
  mediaEntry: ["watchedEpisodes", "lastWatchedAt"],
  mediaItem: ["episodeCount"],
};

describe("columns maintained by triggers", () => {
  it("are never written through Prisma", () => {
    const offenders = prismaWrites()
      .filter(({ model }) => model in TRIGGER_COLUMNS)
      .flatMap(({ file, line, model, args }) =>
        TRIGGER_COLUMNS[model]
          .filter((column) => new RegExp(`\\b${column}\\s*:`).test(args))
          .map((column) => `${file}:${line} writes ${model}.${column}`),
      );

    expect(offenders).toEqual([]);
  });

  it("are never written in raw SQL", () => {
    // Per table: a generic name ("listId") is a plain column elsewhere.
    const assignments = Object.entries(TRIGGER_COLUMNS).map(
      ([model, columns]) =>
        new RegExp(
          `UPDATE\\s+"${model[0].toUpperCase()}${model.slice(1)}"[^;\`]*SET[^;\`]*"(${columns.join("|")})"\\s*=`,
          "i",
        ),
    );
    const offenders = sourceFiles()
      .filter((file) => {
        const source = readFileSync(file, "utf-8");
        return assignments.some((assignment) => assignment.test(source));
      })
      .map((file) => relative(join(__dirname, ".."), file));

    expect(offenders).toEqual([]);
  });

  // work_target_ensure adds a WorkTarget row on each insert that needs it,
  // with its catalog column (docs/adr/0014-work-target-hub.md).
  it("leave WorkTarget to its trigger", () => {
    expect(
      prismaWrites()
        .filter(({ model }) => model === "workTarget")
        .map(({ file, line, op }) => `${file}:${line} workTarget.${op}`),
    ).toEqual([]);
  });
});
