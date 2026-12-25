import { adminUserWhere } from "./admin-user-filter.util";

describe("adminUserWhere", () => {
  const RANGE = {
    activeFrom: "2026-01-01T00:00:00.000Z",
    activeTo: "2026-02-01T00:00:00.000Z",
  };
  const ACTIVE_IN_RANGE = {
    lastActiveAt: {
      gte: new Date(RANGE.activeFrom),
      lt: new Date(RANGE.activeTo),
    },
  };

  it("filters on the activity range alone", () => {
    expect(adminUserWhere(RANGE)).toMatchObject(ACTIVE_IN_RANGE);
  });

  // Both conditions bear on the same column: one used to replace the other.
  it.each([
    ["inactive", { lastActiveAt: { lt: expect.any(Date) } }],
    ["never", { lastActiveAt: null }],
  ])("keeps the %s filter along with the activity range", (filter, kept) => {
    const where = adminUserWhere({ filter, ...RANGE });

    expect(where.AND).toEqual([kept, ACTIVE_IN_RANGE]);
    expect(where).not.toHaveProperty("lastActiveAt");
  });

  it("adds the second factor to them", () => {
    const where = adminUserWhere({ filter: "inactive", ...RANGE, mfa: "yes" });

    expect(where.AND).toHaveLength(3);
  });
});
