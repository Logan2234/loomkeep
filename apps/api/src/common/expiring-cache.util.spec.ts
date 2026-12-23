import { vi } from "vitest";
import { ExpiringCache } from "./expiring-cache.util";

describe("ExpiringCache", () => {
  it("answers a value until it expires", () => {
    let now = 0;
    const cache = new ExpiringCache<string>(1000, 10, () => now);

    cache.set("a", "A");
    now = 999;
    expect(cache.get("a")).toBe("A");
    now = 1000;
    expect(cache.get("a")).toBeUndefined();
  });

  it("drops the oldest entry once full", () => {
    const cache = new ExpiringCache<string>(1000, 2, () => 0);

    cache.set("a", "A");
    cache.set("b", "B");
    cache.set("c", "C");

    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBe("B");
    expect(cache.get("c")).toBe("C");
  });

  it("loads a missing value once for every caller waiting on it", async () => {
    const cache = new ExpiringCache<string | null>(1000, 10, () => 0);
    const load = vi.fn().mockResolvedValue(null);

    await Promise.all([cache.getOrLoad("a", load), cache.getOrLoad("a", load)]);

    await expect(cache.getOrLoad("a", load)).resolves.toBeNull();
    expect(load).toHaveBeenCalledOnce();
  });

  it("asks again after a load that failed", async () => {
    const cache = new ExpiringCache<string>(1000, 10, () => 0);
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue("A");

    await expect(cache.getOrLoad("a", load)).rejects.toThrow("down");
    await expect(cache.getOrLoad("a", load)).resolves.toBe("A");
  });
});
