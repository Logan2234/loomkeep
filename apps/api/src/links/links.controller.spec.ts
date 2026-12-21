import { vi } from "vitest";
import type { LinkResolverService } from "./link-resolver.service";
import { LinksController } from "./links.controller";

describe("LinksController.resolve", () => {
  it("wraps the resolver's answer, and resolves an empty url when none is given", async () => {
    const match = { href: "/app/games/1", kind: "GAME" };
    const resolver = { resolve: vi.fn().mockResolvedValue(match) };
    const controller = new LinksController(
      resolver as unknown as LinkResolverService,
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
