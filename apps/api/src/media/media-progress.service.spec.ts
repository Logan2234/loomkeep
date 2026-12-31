import type { EventEmitter2 } from "@nestjs/event-emitter";
import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { SagaCompletedEvent } from "../work/entry.events";
import { MediaProgressService } from "./media-progress.service";

/** A two-film saga, and the films of it the viewer has finished. */
function makeService(seen: string[]) {
  const eventBus = { emitAsync: vi.fn().mockResolvedValue([]) };
  const prisma = {
    mediaItem: {
      findUnique: vi.fn().mockResolvedValue({ sagaKey: "TMDB:726871" }),
    },
    episode: { findMany: vi.fn().mockResolvedValue([]) },
    saga: {
      findUnique: vi.fn().mockResolvedValue({
        title: "Dune",
        members: [
          { sourceId: "1", upcoming: false },
          { sourceId: "2", upcoming: false },
        ],
      }),
    },
    mediaEntry: {
      findMany: vi.fn().mockResolvedValue(
        seen.map((externalId) => ({
          status: "COMPLETED",
          watchedEpisodes: 0,
          rewatchStartedAt: null,
          mediaItem: {
            type: "MOVIE",
            status: null,
            episodeCount: 0,
            externalIds: [{ externalId }],
          },
        })),
      ),
    },
  };
  const service = new MediaProgressService(
    prisma as unknown as PrismaService,
    eventBus as unknown as EventEmitter2,
  );
  return { service, eventBus };
}

describe("MediaProgressService.publishSagaIfCompleted", () => {
  it("publishes the saga once every film in it is seen", async () => {
    const { service, eventBus } = makeService(["1", "2"]);

    await service.publishSagaIfCompleted("user-1", "item-1");

    expect(eventBus.emitAsync).toHaveBeenCalledExactlyOnceWith(
      SagaCompletedEvent.NAME,
      new SagaCompletedEvent(
        "user-1",
        "MEDIA",
        { key: "TMDB:726871", title: "Dune" },
        2,
      ),
    );
  });

  it("publishes nothing while a film is left to see", async () => {
    const { service, eventBus } = makeService(["1"]);

    await service.publishSagaIfCompleted("user-1", "item-1");

    expect(eventBus.emitAsync).not.toHaveBeenCalled();
  });
});
