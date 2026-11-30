import MutationProbe from "#lib/test/MutationProbe.svelte";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { invalidate } from "./invalidations";
import { keys } from "./keys";

describe("createApiMutation", () => {
  it("refetches what it touched once it succeeds", async () => {
    const { client } = renderWithQuery(MutationProbe, {
      run: () => Promise.resolve(),
      invalidates: invalidate.lists(),
    });
    const spy = vi.spyOn(client, "invalidateQueries");

    await userEvent.click(screen.getByRole("button", { name: "Run" }));

    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({ queryKey: keys.lists.editable() }),
    );
  });

  // A mutation made of several calls (create a list, then add to it) used to
  // leave the screen on the old state when a later call failed, though the
  // first had gone through (audit 2026-11-17, BUG-47).
  it("refetches what it touched even when it fails", async () => {
    const { client } = renderWithQuery(MutationProbe, {
      run: () => Promise.reject(new Error("second call failed")),
      invalidates: invalidate.lists(),
    });
    const spy = vi.spyOn(client, "invalidateQueries");

    await userEvent.click(screen.getByRole("button", { name: "Run" }));

    await screen.findByRole("alert");
    expect(spy).toHaveBeenCalledWith({ queryKey: keys.lists.editable() });
  });

  // A status then a rating changed within a second, on a slow network: the
  // second change was dropped while the first was pending (audit 2026-11-17,
  // BUG-48).
  it("sends a different call made while the first is pending", async () => {
    const run = vi.fn(
      (_args?: string) => new Promise((resolve) => setTimeout(resolve, 50)),
    );
    const { client } = renderWithQuery(MutationProbe, {
      run,
      calls: ["status", "rating"],
      invalidates: invalidate.lists(),
    });
    const spy = vi.spyOn(client, "invalidateQueries");

    await userEvent.click(screen.getByRole("button", { name: "status" }));
    await userEvent.click(screen.getByRole("button", { name: "rating" }));

    expect(run.mock.calls.map(([args]) => args)).toEqual(["status", "rating"]);
    // The first call, no longer the one the mutation follows, still
    // refreshes what it touched.
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
  });

  it("drops the same call made again while it is pending", async () => {
    const run = vi.fn(
      (_args?: string) => new Promise((resolve) => setTimeout(resolve, 50)),
    );
    renderWithQuery(MutationProbe, { run, calls: ["status"] });

    await userEvent.click(screen.getByRole("button", { name: "status" }));
    await userEvent.click(screen.getByRole("button", { name: "status" }));

    expect(run).toHaveBeenCalledOnce();
  });
});
