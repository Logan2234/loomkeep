import { describe, expect, it } from "vitest";
import { DEMO_WORKS, DEMO_XP, demoGain } from "./landing-demo";

const work = (id: string) => DEMO_WORKS.find((w) => w.id === id)!;

/** XP of a work pressed to the end, its first press opening the day. */
const xpToTheEnd = (id: string) => {
  const opened = work(id);
  return Array.from({ length: opened.steps }, (_, step) =>
    demoGain(opened, step, step > 0),
  );
};

describe("landing demo", () => {
  it("gives each episode its XP, and the season's on its last one", () => {
    const xp = xpToTheEnd("severance");

    expect(xp.slice(0, -1).every((gain) => gain === DEMO_XP.episode)).toBe(
      true,
    );
    expect(xp.at(-1)).toBe(DEMO_XP.episode + DEMO_XP.season);
  });

  it("counts reading once a day, then the finished book", () => {
    const xp = xpToTheEnd("horde");

    expect(xp[0]).toBe(DEMO_XP.sessionDay);
    expect(xp.slice(1, -1).every((gain) => gain === 0)).toBe(true);
    expect(xp.at(-1)).toBe(DEMO_XP.book);
  });

  it("ends every work on a full bar, never past it", () => {
    for (const { id, steps, percent } of DEMO_WORKS) {
      if (percent(0) === null) continue;
      expect(percent(steps), id).toBe(100);
      expect(percent(0), id).toBeLessThan(100);
    }
  });

  it("asks for a game to be marked finished, which hours don't tell", () => {
    const game = work("blue-prince");
    const last = game.steps - 1;

    expect(game.action(last)).not.toBe(game.action(0));
    expect(demoGain(game, last, false)).toBe(DEMO_XP.game);
  });
});
