import { vi } from "vitest";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { BooksController } from "../books/books.controller";
import { ReadingGoalService } from "../books/reading-goal.service";
import { GamesController } from "../games/games.controller";
import { MediaLibraryController } from "../media/media-library.controller";
import { MediaWatchBatchService } from "../media/media-watch-batch.service";
import { MusicController } from "../music/music.controller";
import { RelistenService } from "../music/relisten.service";
import type { ListEntriesFilters } from "./entry-lifecycle.util";

const viewer: JwtPayload = { sub: "viewer", email: "viewer@example.com" };

describe("library pagination boundaries", () => {
  const libraries = () => {
    const service = {
      listEntries: vi.fn((_userId: string, _filters: ListEntriesFilters) =>
        Promise.resolve({ items: [], hasMore: false }),
      ),
    };
    return {
      service,
      controllers: [
        new BooksController(
          null!,
          service as never,
          service as unknown as ReadingGoalService,
          null!,
          null!,
          null!,
        ),
        new GamesController(
          null!,
          service as never,
          null!,
          null!,
          null!,
          null!,
        ),
        new MusicController(
          null!,
          service as never,
          service as unknown as RelistenService,
          null!,
        ),
      ],
      media: new MediaLibraryController(
        service as never,
        null!,
        null! as unknown as MediaWatchBatchService,
        null!,
      ),
    };
  };

  it.each(["abc", "Infinity", "-3", "0"])(
    "normalizes invalid page %s and caps the library limit",
    async (page) => {
      const { service, controllers, media } = libraries();

      const query = {
        q: "book",
        favorite: "true",
        status: ["PLANNED"],
        sort: "title",
        order: "asc",
        page,
        limit: "9999",
        lang: "fr",
      };

      for (const controller of controllers) {
        await controller.listEntries(viewer, query);
      }

      await media.listEntries(viewer, { ...query, type: ["MOVIE"] });
      expect(service.listEntries).toHaveBeenCalledTimes(4);

      for (const [, filters] of service.listEntries.mock.calls) {
        expect(filters).toMatchObject({
          page: 1,
          limit: 200,
          q: "book",
          favorite: true,
          statuses: ["PLANNED"],
          lang: "fr",
        });
      }
    },
  );

  it("normalizes session pages before they reach Prisma", async () => {
    const sessions = { list: vi.fn() };
    const books = new BooksController(
      null!,
      null!,
      null! as unknown as ReadingGoalService,
      null!,
      sessions as never,
      null!,
    );
    const games = new GamesController(
      null!,
      null!,
      sessions as never,
      null!,
      null!,
      null!,
    );
    await books.listSessions(viewer, "entry", "abc");
    await games.listSessions(viewer, "entry", "Infinity");
    expect(sessions.list.mock.calls).toEqual([
      ["viewer", "entry", 1],
      ["viewer", "entry", 1],
    ]);
  });
});
