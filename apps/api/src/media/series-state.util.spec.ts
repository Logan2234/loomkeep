import { describe, expect, it } from "vitest";
import { timesSeen } from "./rewatch.util";
import {
  finishRewatch,
  isCaughtUp,
  readHistory,
  type RemovedViewing,
  rewatchScope,
  type SeriesState,
  settle,
  startRewatch,
  stopRewatch,
} from "./series-state.util";
import { deriveStatus } from "./status.util";

const NEW: SeriesState = {
  finishedOnce: false,
  firstFinishedAt: null,
  rewatchStartedAt: null,
  rewatches: [],
};

/** A series and its viewer, changed as the services do. */
class Series {
  episodes: { id: string; aired: boolean; viewings: (Date | null)[] }[] = [];
  state = NEW;
  over = true;
  dropped = false;
  private clock = Date.UTC(2026, 0, 1);
  private released = 0;

  constructor(episodes: number) {
    this.release(episodes);
  }

  now(): Date {
    this.clock += 60_000;
    return new Date(this.clock);
  }

  release(count: number, aired = true): this {
    for (let i = 0; i < count; i++) {
      this.episodes.push({
        id: `e${++this.released}`,
        aired,
        viewings: [],
      });
    }

    return this;
  }

  /** By number, from 1; every episode out when left out. */
  watch(...numbers: number[]): Date {
    const at = this.now();
    const picked = numbers.length
      ? numbers.map((n) => this.episodes[n - 1])
      : this.episodes.filter((e) => e.aired);
    for (const episode of picked) episode.viewings.push(at);
    this.state = settle(this.state, this.episodes);
    return at;
  }

  /** The latest viewing goes; during a rewatch, only one of its own. */
  unwatch(number: number): RemovedViewing | null {
    const episode = this.episodes[number - 1];
    const since = this.state.rewatchStartedAt;
    const latest = episode.viewings
      .filter((at) => !since || (at !== null && at >= since))
      .toSorted((a, b) => (b?.getTime() ?? 0) - (a?.getTime() ?? 0))
      .at(0);
    if (latest === undefined) return null;
    return this.remove([{ episodeId: episode.id, watchedAt: latest }])[0];
  }

  remove(viewings: RemovedViewing[]): RemovedViewing[] {
    for (const { episodeId, watchedAt } of viewings) {
      const episode = this.episodes.find((e) => e.id === episodeId)!;
      episode.viewings.splice(
        episode.viewings.findIndex(
          (at) => at?.getTime() === watchedAt?.getTime(),
        ),
        1,
      );
    }

    this.state = settle(this.state, this.episodes, viewings);
    return viewings;
  }

  /** Every viewing goes, or those of the rewatch under way. */
  clear(...numbers: number[]): RemovedViewing[] {
    const since = this.state.rewatchStartedAt;
    return this.remove(
      numbers.flatMap((n) =>
        this.episodes[n - 1].viewings
          .filter((at) => !since || (at !== null && at >= since))
          .map((watchedAt) => ({
            episodeId: this.episodes[n - 1].id,
            watchedAt,
          })),
      ),
    );
  }

  restore(viewings: RemovedViewing[]): void {
    for (const { episodeId, watchedAt } of viewings)
      // Withdrawn from the catalogue meanwhile, it can't come back.
      this.episodes.find((e) => e.id === episodeId)?.viewings.push(watchedAt);
    this.state = settle(this.state, this.episodes);
  }

  start(from?: Date): boolean {
    const next = startRewatch(this.state, this.episodes, this.now(), from);
    if (next) this.state = next;
    return next !== null;
  }

  stop(): void {
    this.state = stopRewatch(this.state);
  }

  finish(): void {
    this.state = finishRewatch(this.state, this.episodes, this.now());
  }

  get status() {
    const seen = this.episodes.filter((e) => e.viewings.length > 0);
    return deriveStatus(
      "SERIES",
      {
        watched: seen.length,
        left: this.episodes.filter((e) => e.aired && !seen.includes(e)).length,
        total: this.episodes.length,
      },
      this.over,
      this.dropped ? "DROPPED" : "PLANNED",
      this.state.rewatchStartedAt !== null,
    );
  }

  get times(): number {
    return timesSeen({
      type: "SERIES",
      status: this.status,
      rewatching: this.state.rewatchStartedAt !== null,
      finishedOnce: this.state.finishedOnce,
      rewatches: this.state.rewatches.length,
    });
  }

  /** Seen again / covered by the rewatch under way. */
  get progress(): [number, number] {
    const since = this.state.rewatchStartedAt!;
    const scope = rewatchScope(this.episodes, since);
    const again = scope.filter((e) => e.viewings.some((at) => at! >= since));
    return [again.length, scope.length];
  }
}

const seen = (episodes = 3) => {
  const series = new Series(episodes);
  series.watch();
  return series;
};

describe("a series' statuses", () => {
  it("goes from to watch to completed as its episodes are ticked", () => {
    const series = new Series(2);
    expect(series.status).toBe("PLANNED");
    series.watch(1);
    expect(series.status).toBe("WATCHING");
    series.watch(2);
    expect([series.status, series.times]).toEqual(["COMPLETED", 1]);
  });

  it("is up to date once all that is out was seen, more being expected", () => {
    const series = new Series(2).release(1, false);
    series.watch();
    expect([series.status, series.times]).toEqual(["UP_TO_DATE", 0]);

    series.episodes[2].aired = true;
    expect(series.status).toBe("WATCHING");
    series.watch(3);
    expect([series.status, series.times]).toEqual(["COMPLETED", 1]);
  });

  it("goes back to in progress with a new season, still seen once", () => {
    const series = seen().release(2);
    expect([series.status, series.times]).toEqual(["WATCHING", 1]);
    const first = series.state.firstFinishedAt;

    series.watch(4);
    series.unwatch(4);
    expect([series.status, series.times]).toEqual(["WATCHING", 1]);
    series.watch(4, 5);
    expect([series.status, series.times]).toEqual(["COMPLETED", 1]);
    expect(series.state.firstFinishedAt).toEqual(first);
  });
});

describe("a rewatch", () => {
  it("starts only from a series caught up with", () => {
    expect(new Series(2).start()).toBe(false);
    const started = new Series(2);
    started.watch(1);
    expect(started.start()).toBe(false);
    expect(seen().release(1).start()).toBe(false);

    expect(seen().start()).toBe(true);
    const airing = new Series(2).release(1, false);
    airing.watch();
    expect(airing.start()).toBe(true);
    expect(airing.status).toBe("REWATCHING");
  });

  it("starts from nothing, or from the viewing that prompted it", () => {
    const series = seen();
    series.start();
    expect([series.status, series.progress]).toEqual(["REWATCHING", [0, 3]]);

    const prompted = seen();
    prompted.start(prompted.watch(2));
    expect(prompted.progress).toEqual([1, 3]);
  });

  it("starts from nothing after another, never at the end of it", () => {
    const series = seen();
    series.start();
    const end = series.watch();
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);

    // Late or double confirmation of the one that ended: nothing starts.
    series.start(end);
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);
    series.start();
    expect([series.status, series.progress]).toEqual(["REWATCHING", [0, 3]]);
  });

  it("ignores a viewing of the first time round as its start", () => {
    const series = new Series(2);
    const first = series.watch(1);
    series.watch(2);
    series.start(first);
    expect(series.progress).toEqual([0, 2]);
  });

  it("counts at once when all was already seen again", () => {
    const series = seen();
    series.start(series.watch());
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);
  });

  it("ends without waiting for a season out meanwhile", () => {
    const series = seen(2);
    series.start();
    series.watch(1);
    series.release(2);
    expect([series.status, series.progress]).toEqual(["REWATCHING", [1, 2]]);
    series.watch(2);
    expect([series.status, series.times]).toEqual(["WATCHING", 2]);
  });

  it("lets a new season be started before it ends", () => {
    const series = seen(2);
    series.start();
    series.release(1);
    series.watch(3);
    expect([series.status, series.progress]).toEqual(["REWATCHING", [0, 2]]);
    series.watch(1, 2);
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);

    // That first viewing of the new season taken back: the rewatch stands.
    series.unwatch(3);
    expect([series.status, series.times]).toEqual(["WATCHING", 2]);
  });

  it("can be given up, or called done with episodes skipped", () => {
    const given = seen();
    given.start();
    given.watch(1);
    given.stop();
    expect([given.status, given.times]).toEqual(["COMPLETED", 1]);

    const done = seen();
    done.start();
    const last = done.watch(1);
    done.finish();
    expect([done.status, done.times]).toEqual(["COMPLETED", 2]);
    expect(done.state.rewatches[0].finishedAt).toEqual(last);
    // Declared: what happens to its viewings doesn't take it back.
    done.unwatch(1);
    expect([done.status, done.times]).toEqual(["COMPLETED", 2]);
  });

  it("goes on when one of its episodes is unticked after the end", () => {
    const series = seen();
    series.start();
    series.watch();
    series.unwatch(2);
    expect([series.status, series.times]).toEqual(["REWATCHING", 1]);
    expect(series.progress).toEqual([2, 3]);
    series.watch(2);
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);
  });

  it("no longer counts once broken while another is under way", () => {
    const series = seen();
    const again = series.watch();
    series.start(again);
    series.start();
    expect(series.times).toBe(2);
    series.remove([{ episodeId: "e1", watchedAt: again }]);
    expect([series.status, series.times]).toEqual(["REWATCHING", 1]);
  });

  it("goes with the series no longer seen, and comes back when that is undone", () => {
    const series = seen();
    series.start();
    series.watch();
    const removed = series.clear(1);
    expect([series.status, series.times]).toEqual(["WATCHING", 0]);
    series.restore(removed);
    expect([series.status, series.times]).toEqual(["COMPLETED", 2]);
  });

  it("is forgotten when everything is unticked, then seen afresh", () => {
    const series = seen();
    series.start();
    series.watch();
    series.clear(1, 2, 3);
    expect([series.status, series.times]).toEqual(["PLANNED", 0]);
    series.watch();
    expect([series.status, series.times]).toEqual(["COMPLETED", 1]);
  });
});

describe("readHistory", () => {
  const viewed = (...viewings: (Date | null)[][]) =>
    viewings.map((dates, i) => ({
      id: `e${i}`,
      aired: true,
      viewings: dates,
    }));
  const day = (n: number) => new Date(Date.UTC(2026, 0, n));

  it("counts what an import saw several times, once", () => {
    const episodes = viewed([day(1), day(9)], [day(2), day(8)]);
    const state = readHistory(NEW, episodes);
    expect(state).toMatchObject({
      finishedOnce: true,
      firstFinishedAt: day(2),
      rewatches: [{ startedAt: null, finishedAt: day(9) }],
    });
    expect(readHistory(state, episodes).rewatches).toHaveLength(1);
  });

  it("leaves out an episode still to come", () => {
    const episodes = [
      ...viewed([null, null]),
      { id: "next", aired: false, viewings: [] },
    ];
    expect(readHistory(NEW, episodes)).toMatchObject({
      finishedOnce: true,
      firstFinishedAt: null,
      rewatches: [{ finishedAt: null }],
    });
  });
});

/**
 * Anything, in any order, senseless sequences included: whatever the viewer
 * does, the status, the ticks and the count must agree. It found every way a
 * series used to get stuck in progress with all its episodes ticked.
 */
describe("whatever is done to a series", () => {
  function random(seed: number) {
    let x = seed;

    return (n: number) => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return Math.floor((x / 2147483648) * n);
    };
  }

  function check(series: Series, log: string[]) {
    const { state, episodes, status } = series;
    const fail = (rule: string) =>
      expect.fail(`${rule}, after: ${log.join(" > ")}`);
    const isSeen = (e: { viewings: unknown[] }) => e.viewings.length > 0;
    const left = episodes.some((e) => e.aired && !isSeen(e));

    if (state.rewatchStartedAt) {
      const [again, scope] = series.progress;
      if (scope === 0) fail("a rewatch of nothing");
      if (again === scope) fail("a rewatch with everything ticked");
      if (!state.finishedOnce) fail("a rewatch of a series never seen");
    }

    if (!series.dropped) {
      if ((status === "REWATCHING") !== (state.rewatchStartedAt !== null))
        fail("the status and the rewatch disagree");
      if (status === "COMPLETED" && !episodes.every(isSeen))
        fail("completed with an episode unseen");
      if (status === "UP_TO_DATE" && left) fail("up to date with one left");
      if (status === "WATCHING" && !left) fail("in progress with none left");
      if (status === "PLANNED" && episodes.some(isSeen))
        fail("to watch though started");
      if (status === "COMPLETED" && series.times < 1) fail("never seen");
    }

    // The catalogue may withdraw the last episode unseen: the first end is then
    // only noticed at the next change.
    if (
      state.finishedOnce &&
      JSON.stringify(settle(state, episodes)) !== JSON.stringify(state)
    )
      fail("not settled");
  }

  it("keeps the status, the ticks and the count together", () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const rnd = random(seed);
      const series = new Series(1 + rnd(4));
      series.over = rnd(2) === 0;
      let removed: RemovedViewing[] = [];
      let last: Date | undefined;
      const log: string[] = [`${series.episodes.length} episodes`];
      const any = () => 1 + rnd(series.episodes.length);
      const out = () => series.episodes[any() - 1];

      const acts: Record<string, () => unknown> = {
        watch: () => {
          const n = any();
          if (series.episodes[n - 1].aired) last = series.watch(n);
        },
        "watch all": () => (last = series.watch()),
        unwatch: () => {
          const gone = series.unwatch(any());
          if (gone) removed = [gone];
        },
        clear: () => (removed = series.clear(any())),
        "clear all": () =>
          (removed = series.clear(...series.episodes.map((_, i) => i + 1))),
        undo: () => {
          series.restore(removed);
          removed = [];
        },
        "take back an old viewing": () => {
          const { id, viewings } = out();
          if (viewings.length > 0)
            series.remove([
              { episodeId: id, watchedAt: viewings[rnd(viewings.length)] },
            ]);
        },
        "import an undated viewing": () => {
          out().viewings.push(null);
          series.state = readHistory(series.state, series.episodes);
        },
        start: () => {
          const may =
            isCaughtUp(series.episodes) ||
            series.state.rewatchStartedAt !== null;
          if (series.start() !== may) expect.fail("start allowed or refused");
        },
        "start from the last viewing": () => series.start(last),
        stop: () => series.stop(),
        finish: () => series.finish(),
        "add a past rewatch": () => {
          if (series.times > 0)
            series.state = {
              ...series.state,
              rewatches: [
                ...series.state.rewatches,
                { id: null, startedAt: null, finishedAt: null },
              ],
            };
        },
        "remove a rewatch": () =>
          (series.state = {
            ...series.state,
            rewatches: series.state.rewatches.slice(1),
          }),
        "new episode": () => series.release(1),
        "announced episode": () => series.release(1, false),
        "episode comes out": () => (out().aired = true),
        "episode withdrawn": () => {
          const gone = series.episodes.findIndex((e) => !e.viewings.length);
          if (gone > 0) series.episodes.splice(gone, 1);
        },
        "show ends or returns": () => (series.over = !series.over),
        "drop or resume": () => (series.dropped = !series.dropped),
      };
      const names = Object.keys(acts);

      for (let step = 0; step < 25; step++) {
        const name = names[rnd(names.length)];
        log.push(name);
        acts[name]();
        check(series, log);
      }
    }
  });

  it("finds everything back when an untick is undone at once", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const rnd = random(seed);
      const series = seen(1 + rnd(3));
      const any = () => 1 + rnd(series.episodes.length);

      for (let step = 0; step < 12; step++) {
        const act = rnd(5);

        if (act === 0) series.watch(any());
        else if (act === 1) series.start();
        else if (act === 2) series.watch();
        else if (act === 3) series.unwatch(any());
        else {
          const before = [series.status, series.times];
          series.restore(series.clear(any()));
          expect([series.status, series.times]).toEqual(before);
        }
      }
    }
  });
});
