import { describe, expect, it, vi } from "vitest";
import { runInBatches } from "./bulk-batches";

describe("runInBatches", () => {
  it("chains the calls the server asks for, and adds their results up", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce({ updated: 90, skipped: 10, next: "e100" })
      .mockResolvedValueOnce({ updated: 20, skipped: 0, next: null });
    const progress = vi.fn();

    const result = await runInBatches({ filters: {} }, call, {
      onProgress: progress,
    });

    expect(call).toHaveBeenNthCalledWith(1, { filters: {} });
    expect(call).toHaveBeenNthCalledWith(2, { filters: {}, after: "e100" });
    expect(progress).toHaveBeenLastCalledWith(120);
    expect(result).toEqual({ updated: 110, skipped: 10, stopped: false });
  });

  it("stops after the batch under way once asked to", async () => {
    const stop = { requested: false };
    const call = vi.fn(async () => {
      stop.requested = true;
      return { updated: 100, skipped: 0, next: "e100" };
    });

    const result = await runInBatches({ filters: {} }, call, { stop });

    expect(call).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ updated: 100, skipped: 0, stopped: true });
  });
});
