import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import { stubXp } from "../test-utils/stubs";
import { assertSessionOwnership, revokeEntryXp } from "./entry-lifecycle.util";

describe("shared session ownership", () => {
  it("returns the single loaded row and preserves missing/foreign error statuses", async () => {
    const row = { bookEntry: { userId: "owner" } };
    const finder = vi.fn<() => Promise<typeof row>>().mockResolvedValue(row);
    expect(
      await assertSessionOwnership(
        "owner",
        finder,
        (session) => session.bookEntry.userId,
      ),
    ).toBe(row);
    expect(finder).toHaveBeenCalledTimes(1);
    await expect(
      assertSessionOwnership(
        "other",
        finder,
        (session) => session.bookEntry.userId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      assertSessionOwnership(
        "owner",
        async () => null,
        () => "owner",
      ),
    ).rejects.toBeInstanceOf(AppException);
  });
});

describe("entry XP", () => {
  it("awaits revocations in the domain's specified order", async () => {
    const xp = stubXp();
    const order: string[] = [];
    vi.mocked(xp.revokeBySource).mockImplementation(async (userId, source) => {
      await Promise.resolve();
      order.push(`${userId}:${source}`);
    });
    await revokeEntryXp(xp, "owner", [
      { sourceType: "MusicEntry", ids: ["entry"] },
      { sourceType: "Entry", ids: ["entry"] },
      { sourceType: "Review", ids: ["review"] },
    ]);
    expect(order).toEqual(["owner:MusicEntry", "owner:Entry", "owner:Review"]);
  });
});
