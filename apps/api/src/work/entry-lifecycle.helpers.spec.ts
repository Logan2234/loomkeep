import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import { assertSessionOwnership } from "./entry-lifecycle.util";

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
