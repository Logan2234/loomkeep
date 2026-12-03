import { Logger } from "@nestjs/common";
import { vi, type Mock } from "vitest";
import type { AgeGateService } from "../users/age-gate.service";
import { MediaCatalogController } from "./media-catalog.controller";
import type { MediaItemService } from "./media-item.service";

const user = { sub: "user-1" } as never;

describe("MediaCatalogController.search", () => {
  function makeController(searchPage: Mock, allowAdult = true) {
    const ageGate = {
      allowsAdultContent: vi.fn().mockResolvedValue(allowAdult),
    } as unknown as AgeGateService;

    return new MediaCatalogController({} as MediaItemService, ageGate, {
      searchPage,
    } as never);
  }

  it("answers an empty page rather than failing when TMDB is down", async () => {
    const controller = makeController(
      vi.fn().mockRejectedValue(new Error("TMDB is down")),
    );

    const result = await controller.search(user, { q: "show" } as never);

    expect(result).toEqual({ items: [], hasMore: false });
  });

  it("logs a TMDB failure instead of passing it off as no results", async () => {
    const warn = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => {});
    const controller = makeController(
      vi.fn().mockRejectedValue(new Error("TMDB is down")),
    );

    await controller.search(user, { q: "show" } as never);

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("TMDB"),
      expect.any(Error),
    );
    warn.mockRestore();
  });

  it("keeps paging when the 18+ filter empties a page TMDB filled", async () => {
    const controller = makeController(
      vi.fn().mockResolvedValue({
        items: [{ id: "t1", title: "Show", isAdult: true }],
        hasMore: true,
      }),
      false,
    );

    const result = await controller.search(user, { q: "show" } as never);

    expect(result).toEqual({ items: [], hasMore: true });
  });

  it("keeps paging while TMDB has results the anime filter left out", async () => {
    const searchPage = vi.fn().mockResolvedValue({ items: [], hasMore: true });
    const controller = makeController(searchPage);

    const result = await controller.search(user, {
      q: "x",
      type: "ANIME",
      page: 2,
    } as never);

    expect(searchPage).toHaveBeenCalledWith("x", "ANIME", 2, undefined);
    expect(result.hasMore).toBe(true);
  });
});
