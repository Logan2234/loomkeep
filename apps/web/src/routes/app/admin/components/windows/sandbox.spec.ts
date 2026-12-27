import { API_URL } from "#lib/api/core.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openSandbox } from "./sandbox";

const real = vi.fn(async () => new Response("real"));
let leave: () => void;

beforeEach(() => {
  vi.stubGlobal("location", { href: "http://localhost/" });
  vi.stubGlobal("fetch", real);
  real.mockClear();
  leave = openSandbox([[/^\/lists\/1$/, { title: "Example" }]]);
});
afterEach(() => vi.unstubAllGlobals());

it("answers what the example holds, and lets the other reads through", async () => {
  const read = await fetch(`${API_URL}/lists/1?lang=en`);
  expect(await read.json()).toEqual({ title: "Example" });
  expect(real).not.toHaveBeenCalled();

  await fetch(`${API_URL}/lists/2`);
  expect(real).toHaveBeenCalledOnce();
});

it("refuses every change but the app's own", async () => {
  const change = await fetch(`${API_URL}/users/me`, { method: "DELETE" });
  expect(change.status).toBe(400);
  expect(real).not.toHaveBeenCalled();

  await fetch(`${API_URL}/auth/refresh`, { method: "POST" });
  expect(real).toHaveBeenCalledOnce();
});

it("gives the network back once closed", () => {
  leave();
  expect(globalThis.fetch).toBe(real);
});
