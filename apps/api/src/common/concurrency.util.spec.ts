import { createLimiter } from "./concurrency.util";

describe("createLimiter", () => {
  it("runs a few tasks at a time, in turn, whatever becomes of them", async () => {
    const limited = createLimiter(2);
    let running = 0;
    let most = 0;

    const task = (fails: boolean) => async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running--;
      if (fails) throw new Error("no");
      return "done";
    };

    const results = await Promise.allSettled(
      [false, true, false, true, false].map((fails) => limited(task(fails))),
    );
    expect(most).toBe(2);
    expect(results.map(({ status }) => status)).toEqual([
      "fulfilled",
      "rejected",
      "fulfilled",
      "rejected",
      "fulfilled",
    ]);
  });
});
