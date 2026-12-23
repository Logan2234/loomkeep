import { expect, it } from "vitest";
import { LayoutAutosave } from "./layout-autosave.svelte";

function autosave() {
  const saved: string[] = [];
  const answers: (() => void)[] = [];
  const history = new LayoutAutosave<string>((state) => {
    saved.push(state);
    return new Promise<void>((resolve) => answers.push(resolve));
  });

  const answer = async () => {
    answers.shift()!();
    await new Promise((resolve) => setTimeout(resolve));
  };

  return { history, saved, answer };
}

it("saves one change at a time and skips the ones made meanwhile", async () => {
  const { history, saved, answer } = autosave();

  history.change("a", "b");
  history.change("b", "c");
  history.change("c", "d");
  expect(saved).toEqual(["b"]);

  await answer();
  expect(saved).toEqual(["b", "d"]);

  await answer();
  await history.settled();
  expect(saved).toEqual(["b", "d"]);
});

it("goes back one change at a time, saving each", async () => {
  const { history, saved, answer } = autosave();
  history.change("a", "b");
  await answer();
  history.change("b", "c");
  await answer();

  expect(history.undo()).toBe("b");
  await answer();
  expect(history.undo()).toBe("a");
  await answer();

  expect(saved).toEqual(["b", "c", "b", "a"]);
  expect(history.canUndo).toBe(false);
  expect(history.undo()).toBeUndefined();
});
