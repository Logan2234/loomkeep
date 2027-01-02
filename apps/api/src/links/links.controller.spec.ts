import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { LinkResolverService } from "./link-resolver.service";
import { LinksController } from "./links.controller";
import type { WorkPreviewService } from "./work-preview.service";

describe("LinksController.resolve", () => {
  it("wraps the resolver's answer, and resolves an empty url when none is given", async () => {
    const match = { href: "/app/games/1", kind: "GAME" };
    const resolver = { resolve: vi.fn().mockResolvedValue(match) };
    const controller = new LinksController(
      resolver as unknown as LinkResolverService,
      {} as WorkPreviewService,
      {} as ConfigService,
    );

    expect(
      await controller.resolve("https://store.steampowered.com/app/1"),
    ).toEqual({
      match,
    });
    expect(resolver.resolve).toHaveBeenCalledWith(
      "https://store.steampowered.com/app/1",
    );

    resolver.resolve.mockResolvedValue(null);
    expect(await controller.resolve()).toEqual({ match: null });
    expect(resolver.resolve).toHaveBeenLastCalledWith("");
  });
});

describe("LinksController.preview", () => {
  function makeController(indexing: string | undefined) {
    const previews = { find: vi.fn().mockResolvedValue({ title: "Dune" }) };
    const controller = new LinksController(
      {} as LinkResolverService,
      previews as unknown as WorkPreviewService,
      { get: () => indexing } as unknown as ConfigService,
    );
    return { controller, previews };
  }

  it("answers on an instance open to search engines", async () => {
    const { controller } = makeController("true");

    await expect(controller.preview("/app/games/1")).resolves.toEqual({
      title: "Dune",
    });
  });

  // Anonymous: elsewhere it would tell a stranger what the instance holds.
  it("reads nothing on any other instance", async () => {
    const { controller, previews } = makeController(undefined);

    await expect(controller.preview("/app/games/1")).rejects.toMatchObject({
      status: 404,
    });
    expect(previews.find).not.toHaveBeenCalled();
  });
});
