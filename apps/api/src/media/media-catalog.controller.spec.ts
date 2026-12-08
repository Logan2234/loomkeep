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

    return new MediaCatalogController(
      {} as MediaItemService,
      ageGate,
      { searchPage } as never,
      {} as never,
    );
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

describe("MediaCatalogController.getDiscoverShelf", () => {
  function makeController(shelf: Mock, allowAdult = false) {
    const ageGate = {
      allowsAdultContent: vi.fn().mockResolvedValue(allowAdult),
    } as unknown as AgeGateService;
    return new MediaCatalogController(
      {} as MediaItemService,
      ageGate,
      {} as never,
      { shelf } as never,
    );
  }

  it("refuses a shelf it doesn't know", async () => {
    const shelf = vi.fn();

    await expect(
      makeController(shelf).getDiscoverShelf(user, "NEW", {}),
    ).rejects.toMatchObject({ status: 400 });
    expect(shelf).not.toHaveBeenCalled();
  });

  it("strips 18+ titles for an account that didn't opt in", async () => {
    const shelf = vi.fn().mockResolvedValue({
      items: [
        { sourceId: "1", isAdult: true },
        { sourceId: "2", isAdult: false },
      ],
      hasMore: true,
    });

    const result = await makeController(shelf).getDiscoverShelf(
      user,
      "trending",
      { page: 3, lang: "fr" },
      "fr-BE",
    );

    expect(shelf).toHaveBeenCalledWith("user-1", "trending", 3, "fr", "fr-BE");
    expect(result).toEqual({
      items: [{ sourceId: "2", isAdult: false }],
      hasMore: true,
    });
  });
});

describe("MediaCatalogController.getDiscover", () => {
  it("answers the user's shelves for their browser's country", async () => {
    const shelves = vi.fn().mockResolvedValue({
      region: "BE",
      hasServices: false,
      shelves: ["cinema", "trending"],
    });
    const controller = new MediaCatalogController(
      {} as MediaItemService,
      {} as AgeGateService,
      {} as never,
      { shelves } as never,
    );

    const result = await controller.getDiscover(user, "fr-BE");

    expect(shelves).toHaveBeenCalledWith("user-1", "fr-BE");
    expect(result.shelves).toEqual(["cinema", "trending"]);
  });
});
