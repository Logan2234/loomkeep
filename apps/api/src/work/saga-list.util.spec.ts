import { describe, expect, it } from "vitest";
import { listSagasByProgress, sagaDates } from "./saga-list.util";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const work = (title: string, state: "seen" | "toSee" | "upcoming") => ({
  title,
  state,
});
type Work = ReturnType<typeof work>;

const reader = {
  isSeen: (w: Work) => w.state === "seen",
  isDropped: () => false,
  isUpcoming: (w: Work) => w.state === "upcoming",
};

const dates = sagaDates([
  { key: "dune", updatedAt: day(2), finishedAt: day(3) },
  { key: "dune", updatedAt: day(5), finishedAt: null },
  { key: "dune", updatedAt: day(4), finishedAt: day(4) },
  { key: "alien", updatedAt: day(6), finishedAt: null },
  { key: "avatar", updatedAt: day(1), finishedAt: day(1) },
  { key: "saw", updatedAt: day(1), finishedAt: day(1) },
  { key: "heat", updatedAt: day(1), finishedAt: null },
]);

const sagas = [
  {
    key: "dune",
    title: "Dune",
    members: [work("Dune", "seen"), work("Messiah", "toSee")],
  },
  {
    key: "alien",
    title: "Alien",
    members: [work("Alien", "seen"), work("Aliens", "toSee")],
  },
  {
    key: "avatar",
    title: "Avatar",
    members: [work("Avatar", "seen"), work("Avatar 4", "upcoming")],
  },
  { key: "saw", title: "Saw", members: [work("Saw", "seen")] },
  { key: "heat", title: "Heat", members: [work("Heat", "toSee")] },
];

const keysOf = (filters: Parameters<typeof listSagasByProgress>[3]) => {
  const lists = listSagasByProgress(sagas, dates, reader, filters);
  return {
    inProgress: lists.inProgress.map((s) => s.key),
    waiting: lists.waiting.map((s) => s.key),
    finished: lists.finished.map((s) => s.key),
  };
};

describe("listSagasByProgress", () => {
  it("splits the sagas by progress, latest activity first, and leaves out one never started", () => {
    expect(keysOf({})).toEqual({
      inProgress: ["alien", "dune"],
      waiting: ["avatar"],
      finished: ["saw"],
    });
  });

  it("reverses the order when asked", () => {
    expect(keysOf({ order: "asc" }).inProgress).toEqual(["dune", "alien"]);
  });

  it("searches the saga's title and its works', whatever the case", () => {
    expect(keysOf({ q: " messIAH " })).toEqual({
      inProgress: ["dune"],
      waiting: [],
      finished: [],
    });
  });

  it("dates a saga by its latest activity and its latest finish", () => {
    const { inProgress } = listSagasByProgress(sagas, dates, reader, {});

    expect(inProgress.find((s) => s.key === "dune")).toMatchObject({
      lastActivityAt: day(5).toISOString(),
      finishedAt: day(4).toISOString(),
    });
    expect(inProgress.find((s) => s.key === "alien")?.finishedAt).toBeNull();
  });
});
