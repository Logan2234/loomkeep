import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi } from "vitest";
import { AppException } from "../common/app.exception";
import type { ListItemService } from "../lists/list-item.service";
import {
  addToList,
  applyBulkUpdate,
  assertBulkUpdate,
  bulkDeleteEntries,
  type BulkEntryRow,
  bulkTargetWhere,
} from "./bulk-entries.util";

const row = (overrides: Partial<BulkEntryRow> = {}): BulkEntryRow => ({
  id: "entry-1",
  itemId: "item-1",
  status: "PLAYING",
  favorite: false,
  ownershipStatus: "NONE",
  ownershipSource: null,
  ...overrides,
});

function ops() {
  return {
    update: vi.fn().mockResolvedValue(undefined),
    addToList: vi.fn().mockResolvedValue(true),
  };
}

describe("assertBulkUpdate", () => {
  it.each([
    ["no target", { status: "PLAYING" }],
    ["two targets", { ids: ["a"], filters: {}, status: "PLAYING" }],
    ["no action", { ids: ["a"] }],
    ["two actions", { ids: ["a"], status: "PLAYING", favorite: true }],
    ["a source with no ownership", { ids: ["a"], ownershipSource: "Steam" }],
  ])("rejects a request with %s", (_label, dto) => {
    expect(() => assertBulkUpdate(dto)).toThrow(
      expect.objectContaining({ code: ErrorCode.LibraryBulkInvalid }),
    );
  });

  it("accepts one target and one action", () => {
    expect(() =>
      assertBulkUpdate({ filters: {}, favorite: false }),
    ).not.toThrow();
  });
});

describe("applyBulkUpdate", () => {
  it("writes the status through the domain's update and skips entries already there", async () => {
    const o = ops();

    const result = await applyBulkUpdate(
      [row({ id: "a" }), row({ id: "b", status: "COMPLETED" })],
      { ids: ["a", "b"], status: "COMPLETED" },
      o,
    );

    expect(o.update).toHaveBeenCalledTimes(1);
    expect(o.update).toHaveBeenCalledWith("a", { status: "COMPLETED" });
    expect(result).toEqual({ updated: 1, skipped: 1 });
  });

  it("sets the ownership source picked with it, and skips an entry already owned that way", async () => {
    const o = ops();

    const result = await applyBulkUpdate(
      [
        row({ id: "a", ownershipStatus: "DIGITAL" }),
        row({
          id: "b",
          ownershipStatus: "STREAMING",
          ownershipSource: "Netflix",
        }),
      ],
      {
        ids: ["a", "b"],
        ownershipStatus: "STREAMING",
        ownershipSource: "Netflix",
      },
      o,
    );

    expect(o.update).toHaveBeenCalledTimes(1);
    expect(o.update).toHaveBeenCalledWith("a", {
      ownershipStatus: "STREAMING",
      ownershipSource: "Netflix",
    });
    expect(result).toEqual({ updated: 1, skipped: 1 });
  });

  it("clears the ownership source along with a new ownership status", async () => {
    const o = ops();

    await applyBulkUpdate(
      [row({ ownershipStatus: "DIGITAL" })],
      { ids: ["entry-1"], ownershipStatus: "PHYSICAL" },
      o,
    );

    expect(o.update).toHaveBeenCalledWith("entry-1", {
      ownershipStatus: "PHYSICAL",
      ownershipSource: null,
    });
  });

  it("adds each work to the list and counts the ones already in it as skipped", async () => {
    const o = ops();
    o.addToList.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const result = await applyBulkUpdate(
      [row({ itemId: "x" }), row({ id: "entry-2", itemId: "y" })],
      { ids: ["entry-1", "entry-2"], listId: "list-1" },
      o,
    );

    expect(o.addToList).toHaveBeenNthCalledWith(1, "x", "list-1");
    expect(o.addToList).toHaveBeenNthCalledWith(2, "y", "list-1");
    expect(result).toEqual({ updated: 1, skipped: 1 });
  });

  it("hands the status to the domain's own rule when it has one", async () => {
    const setStatus = vi.fn().mockResolvedValue(true);
    const o = { ...ops(), setStatus };

    await applyBulkUpdate(
      [row()],
      { ids: ["entry-1"], status: "COMPLETED" },
      o,
    );

    expect(setStatus).toHaveBeenCalledWith(row(), "COMPLETED");
    expect(o.update).not.toHaveBeenCalled();
  });
});

describe("addToList", () => {
  it("treats a work already in the list as skipped, not as a failure", async () => {
    const lists = {
      addItem: vi
        .fn()
        .mockRejectedValue(
          new AppException(409, ErrorCode.ListItemAlreadyExists),
        ),
    } as unknown as ListItemService;

    await expect(
      addToList(lists, "user-1", "list-1", "GAME", "item-1"),
    ).resolves.toBe(false);
  });
});

describe("bulkTargetWhere", () => {
  const entryWhere = vi.fn((userId: string) => ({ userId, status: "PLANNED" }));

  it("keeps an explicit selection to the caller's own entries", () => {
    expect(bulkTargetWhere("u1", { ids: ["a", "b"] }, entryWhere)).toEqual({
      userId: "u1",
      id: { in: ["a", "b"] },
    });
  });

  it("resumes the caller's filtered entries after the previous batch", () => {
    expect(
      bulkTargetWhere("u1", { filters: {}, after: "a" }, entryWhere),
    ).toEqual({
      AND: [{ userId: "u1", status: "PLANNED" }, { id: { gt: "a" } }],
    });
  });
});

describe("bulkDeleteEntries", () => {
  const entries = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: `e${i}` }));

  it("removes every entry of an explicit selection", async () => {
    const remove = vi.fn();

    await expect(
      bulkDeleteEntries(
        { ids: ["e0", "e1"] },
        () => Promise.resolve(entries(2)),
        remove,
      ),
    ).resolves.toEqual({ updated: 2, skipped: 0, next: null });
    expect(remove.mock.calls).toEqual([["e0"], ["e1"]]);
  });

  it("stops at one batch of a filtered library, and says where to resume", async () => {
    const remove = vi.fn();

    const result = await bulkDeleteEntries(
      { filters: {} },
      // One more than a batch: what `find` is asked for.
      (batch) => Promise.resolve(entries(batch!.take)),
      remove,
    );

    expect(remove).toHaveBeenCalledTimes(100);
    expect(result).toEqual({ updated: 100, skipped: 0, next: "e99" });
  });

  it("removes nothing without exactly one target", async () => {
    const find = vi.fn();

    await expect(bulkDeleteEntries({}, find, vi.fn())).rejects.toMatchObject({
      code: "library.bulk_invalid",
    });
    expect(find).not.toHaveBeenCalled();
  });
});
