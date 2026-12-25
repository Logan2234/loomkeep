import { WorkTargetType } from "@loomkeep/shared/enums";
import { vi } from "vitest";
import { ListItemService } from "../lists/list-item.service";
import { ImportListWriter } from "./import-list.writer";

function setup(taken: string[] = []) {
  const lists = {
    create: vi.fn().mockResolvedValue({ id: "l1" }),
    addImportedItems: vi.fn().mockResolvedValue(2),
  };
  const prisma = {
    list: {
      findMany: vi.fn().mockResolvedValue(taken.map((title) => ({ title }))),
    },
  };
  return {
    writer: new ImportListWriter(
      prisma as never,
      lists as never,
      lists as unknown as ListItemService,
    ),
    lists,
  };
}

const item = (targetId: string, note: string | null = null) => ({
  targetType: WorkTargetType.MEDIA,
  targetId,
  note,
});

const list = (title: string, items: ReturnType<typeof item>[]) => ({
  title,
  description: null,
  items: vi.fn().mockResolvedValue(items),
});

describe("ImportListWriter", () => {
  it("plans only the lists whose title is free", async () => {
    const { writer } = setup(["Best of"]);

    await expect(
      writer.plan("u1", [
        { name: "Best of", itemCount: 3 },
        { name: "To rewatch", itemCount: 1 },
      ]),
    ).resolves.toEqual([{ name: "To rewatch", itemCount: 1 }]);
  });

  it("creates a list with each work once, its first note kept", async () => {
    const { writer, lists } = setup();

    await expect(
      writer.write("u1", [
        list("Best of", [item("a", "first"), item("b"), item("a", "again")]),
      ]),
    ).resolves.toEqual({ created: 1, overLimit: 2 });

    expect(lists.addImportedItems).toHaveBeenCalledWith("u1", "l1", [
      item("a", "first"),
      item("b"),
    ]);
  });

  it("skips a taken title without resolving it, and a list left empty", async () => {
    const { writer, lists } = setup(["Best of"]);
    const taken = list("Best of", [item("a")]);

    await expect(
      writer.write("u1", [taken, list("Empty", [])]),
    ).resolves.toEqual({ created: 0, overLimit: 0 });

    expect(taken.items).not.toHaveBeenCalled();
    expect(lists.create).not.toHaveBeenCalled();
  });

  it("creates only the first of two lists of the same name", async () => {
    const { writer, lists } = setup();

    await writer.write("u1", [
      list("Best of", [item("a")]),
      list("Best of", [item("b")]),
    ]);

    expect(lists.create).toHaveBeenCalledOnce();
  });
});
