import { beforeEach, describe, expect, it, vi } from "vitest";
import { isHostedInstance } from "./hosted";

const state = vi.hoisted(() => ({
  url: new URL("http://localhost:5173/"),
  forced: undefined as string | undefined,
}));
vi.mock("$app/state", () => ({ page: state }));
vi.mock("$app/env/public", () => ({
  get PUBLIC_FORCE_HOSTED() {
    return state.forced;
  },
}));

beforeEach(() => {
  state.url = new URL("http://localhost:5173/");
  state.forced = undefined;
});

describe("isHostedInstance", () => {
  it("reads the address", () => {
    expect(isHostedInstance()).toBe(false);

    state.url = new URL("https://loomkeep.app/");
    expect(isHostedInstance()).toBe(true);
  });

  it("can be forced from any address for dev and CI", () => {
    state.forced = "true";

    expect(isHostedInstance()).toBe(true);
  });
});
