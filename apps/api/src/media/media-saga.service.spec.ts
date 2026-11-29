import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { AgeGateService } from "../users/age-gate.service";
import type {
  MediaSagaResponseDto,
  SagaMemberResponseDto,
} from "./dto/media-saga-response.dto";
import type { MediaProgressService } from "./media-progress.service";
import { MediaSagaService } from "./media-saga.service";
import type { SagaSyncService } from "./saga-sync.service";

const member = (
  sourceId: string,
  extra: Partial<SagaMemberResponseDto> = {},
): SagaMemberResponseDto => ({
  source: "ANILIST",
  sourceId,
  type: "ANIME",
  title: `Work ${sourceId}`,
  year: 2020,
  coverUrl: null,
  isAdult: false,
  releaseDate: "2020-04-01",
  format: "TV",
  episodes: 12,
  upcoming: false,
  status: null,
  ...extra,
});

const franchise: MediaSagaResponseDto = {
  key: "ANILIST:1",
  title: "Work 1",
  members: [member("1"), member("2"), member("3", { isAdult: true })],
};

function makeService(allowAdult = false) {
  const sagas = {
    read: vi.fn().mockResolvedValue(franchise),
    rememberMembership: vi.fn().mockResolvedValue(0),
    sync: vi.fn().mockResolvedValue(undefined),
    readCollection: vi.fn().mockResolvedValue(null),
  };
  const library = {
    statusesBySourceId: vi
      .fn()
      .mockResolvedValue(new Map([["1", "COMPLETED"]])),
  };
  const ageGate = {
    allowsAdultContent: vi.fn().mockResolvedValue(allowAdult),
  };
  const prisma = {
    mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    saga: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    sagaTranslation: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    },
  };
  const service = new MediaSagaService(
    prisma as unknown as PrismaService,
    sagas as unknown as SagaSyncService,
    library as unknown as MediaProgressService,
    ageGate as unknown as AgeGateService,
  );
  return { service, sagas, library, prisma };
}

describe("MediaSagaService", () => {
  it("adds the viewer's status to each work and tags the tracked ones with the saga", async () => {
    const { service, sagas, library } = makeService(true);

    const saga = await service.getSaga("user-1", "ANIME", "2", "fr");

    expect(saga?.members.map((m) => [m.sourceId, m.status])).toEqual([
      ["1", "COMPLETED"],
      ["2", null],
      ["3", null],
    ]);
    expect(sagas.read).toHaveBeenCalledWith("ANIME", "2", "fr");
    expect(library.statusesBySourceId).toHaveBeenCalledWith(
      "user-1",
      "ANILIST",
      "ANIME",
      ["1", "2", "3"],
    );
    expect(sagas.rememberMembership).toHaveBeenCalledWith(
      "ANIME",
      ["1", "2", "3"],
      "ANILIST:1",
    );
  });

  it("saves the saga at once when a work of it was just tracked", async () => {
    const { service, sagas } = makeService(true);
    sagas.rememberMembership.mockResolvedValue(1);

    await service.getSaga("user-1", "ANIME", "2");

    expect(sagas.sync).toHaveBeenCalledWith("ANIME", "2");
  });

  it("leaves 18+ works out for an account that can't see them", async () => {
    const { service } = makeService(false);

    const saga = await service.getSaga("user-1", "ANIME", "1");

    expect(saga?.members.map((m) => m.sourceId)).toEqual(["1", "2"]);
  });

  it("has no saga to offer for a series", async () => {
    const { service, sagas } = makeService();

    expect(await service.getSaga("user-1", "SERIES", "1399")).toBeNull();
    expect(sagas.read).not.toHaveBeenCalled();
  });

  it("lists the library's sagas in progress and waiting, most recently touched first", async () => {
    const { service, prisma, library } = makeService(true);
    const row = (sagaKey: string, sourceId: string, upcoming = false) => ({
      sagaKey,
      source: "TMDB",
      sourceId,
      type: "MOVIE",
      position: Number(sourceId),
      title: `Film ${sourceId}`,
      coverUrl: null,
      releaseDate: upcoming ? null : "2020-01-01",
      format: null,
      episodes: null,
      isAdult: false,
      upcoming,
    });
    prisma.mediaEntry.findMany.mockResolvedValue([
      { updatedAt: new Date("2026-09-01"), mediaItem: { sagaKey: "TMDB:1" } },
      { updatedAt: new Date("2026-10-01"), mediaItem: { sagaKey: "TMDB:2" } },
      { updatedAt: new Date("2026-08-01"), mediaItem: { sagaKey: "TMDB:3" } },
      {
        updatedAt: new Date("2026-07-20"),
        finishedAt: new Date("2026-07-15"),
        mediaItem: { sagaKey: "TMDB:4" },
      },
    ]);
    prisma.saga.findMany.mockResolvedValue([
      {
        key: "TMDB:1",
        title: "Alpha",
        members: [row("TMDB:1", "11"), row("TMDB:1", "12")],
      },
      {
        key: "TMDB:2",
        title: "Beta",
        members: [row("TMDB:2", "21"), row("TMDB:2", "22")],
      },
      {
        key: "TMDB:3",
        title: "Gamma",
        members: [row("TMDB:3", "31"), row("TMDB:3", "32", true)],
      },
      {
        key: "TMDB:4",
        title: "Delta",
        members: [row("TMDB:4", "41"), row("TMDB:4", "42")],
      },
    ]);
    library.statusesBySourceId.mockResolvedValue(
      new Map([
        ["11", "COMPLETED"],
        ["21", "COMPLETED"],
        ["31", "COMPLETED"],
        ["41", "COMPLETED"],
        ["42", "DROPPED"],
      ]),
    );

    const sagas = await service.listSagas("user-1");

    expect(sagas.inProgress.map((s) => [s.title, s.next?.sourceId])).toEqual([
      ["Beta", "22"],
      ["Alpha", "12"],
    ]);
    expect(sagas.waiting.map((s) => [s.title, s.next?.sourceId])).toEqual([
      ["Gamma", "32"],
    ]);
    expect(sagas.finished.map((s) => [s.title, s.finishedAt])).toEqual([
      ["Delta", "2026-07-15T00:00:00.000Z"],
    ]);
  });

  // The translation used to be asked of TMDB inside the GET, one request
  // per saga, with failures swallowed silently (audit 2026-11-17, PRF-15).
  it("answers with the saved titles at once and translates film sagas in the background", async () => {
    const { service, prisma, library, sagas } = makeService(true);
    const row = (sagaKey: string, sourceId: string, type = "MOVIE") => ({
      sagaKey,
      source: type === "ANIME" ? "ANILIST" : "TMDB",
      sourceId,
      type,
      position: 0,
      title: `Saved ${sourceId}`,
      coverUrl: null,
      releaseDate: "2020-01-01",
      format: null,
      episodes: null,
      isAdult: false,
      upcoming: false,
    });
    prisma.mediaEntry.findMany.mockResolvedValue([
      {
        updatedAt: new Date("2026-10-01"),
        mediaItem: { sagaKey: "TMDB:726871" },
      },
      {
        updatedAt: new Date("2026-09-01"),
        mediaItem: { sagaKey: "ANILIST:1" },
      },
    ]);
    prisma.saga.findMany.mockResolvedValue([
      {
        key: "TMDB:726871",
        title: "Dune Collection",
        members: [row("TMDB:726871", "1"), row("TMDB:726871", "2")],
      },
      {
        key: "ANILIST:1",
        title: "Attack on Titan",
        members: [
          row("ANILIST:1", "10", "ANIME"),
          row("ANILIST:1", "11", "ANIME"),
        ],
      },
    ]);
    library.statusesBySourceId.mockResolvedValue(
      new Map([
        ["1", "COMPLETED"],
        ["10", "COMPLETED"],
      ]),
    );
    sagas.readCollection.mockResolvedValue({
      key: "TMDB:726871",
      title: "Dune - Saga",
      members: [
        member("1", { title: "Dune" }),
        member("2", { title: "Dune : Deuxième partie" }),
      ],
    });

    const result = await service.listSagas("user-1", { lang: "fr" });

    expect(result.inProgress.map((s) => [s.title, s.next?.title])).toEqual([
      ["Dune Collection", "Saved 2"],
      ["Attack on Titan", "Saved 11"],
    ]);
    await vi.waitFor(() =>
      expect(prisma.sagaTranslation.upsert).toHaveBeenCalled(),
    );
    expect(sagas.readCollection).toHaveBeenCalledOnce();
    expect(sagas.readCollection).toHaveBeenCalledWith(
      "TMDB:726871",
      ["1", "2"],
      "fr",
    );
    expect(prisma.sagaTranslation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          sagaKey: "TMDB:726871",
          locale: "fr",
          title: "Dune - Saga",
          memberTitles: { "1": "Dune", "2": "Dune : Deuxième partie" },
        },
      }),
    );
  });

  describe("a saved translation", () => {
    function withDuneSaga(memberTitles: Record<string, string>) {
      const setup = makeService(true);
      const film = (sourceId: string) => ({
        sagaKey: "TMDB:726871",
        source: "TMDB",
        sourceId,
        type: "MOVIE",
        position: Number(sourceId),
        title: `Saved ${sourceId}`,
        coverUrl: null,
        releaseDate: "2020-01-01",
        format: null,
        episodes: null,
        isAdult: false,
        upcoming: false,
      });
      setup.prisma.mediaEntry.findMany.mockResolvedValue([
        {
          updatedAt: new Date("2026-10-01"),
          mediaItem: { sagaKey: "TMDB:726871" },
        },
      ]);
      setup.prisma.saga.findMany.mockResolvedValue([
        {
          key: "TMDB:726871",
          title: "Dune Collection",
          members: [film("1"), film("2")],
        },
      ]);
      setup.prisma.sagaTranslation.findMany.mockResolvedValue([
        {
          sagaKey: "TMDB:726871",
          locale: "fr",
          title: "Dune - Saga",
          memberTitles,
        },
      ]);
      setup.library.statusesBySourceId.mockResolvedValue(
        new Map([["1", "COMPLETED"]]),
      );
      return setup;
    }

    it("is read back without asking TMDB again", async () => {
      const { service, sagas } = withDuneSaga({
        "1": "Dune",
        "2": "Dune : Deuxième partie",
      });

      const result = await service.listSagas("user-1", { lang: "fr" });

      expect(result.inProgress.map((s) => [s.title, s.next?.title])).toEqual([
        ["Dune - Saga", "Dune : Deuxième partie"],
      ]);
      expect(sagas.readCollection).not.toHaveBeenCalled();
    });

    it("is asked again once a work joined the saga", async () => {
      const { service, sagas } = withDuneSaga({ "1": "Dune" });

      await service.listSagas("user-1", { lang: "fr" });

      await vi.waitFor(() =>
        expect(sagas.readCollection).toHaveBeenCalledOnce(),
      );
    });

    // A saga TMDB has no collection for (fewer than two films) was asked
    // again on every call, never saved.
    it("keeps the saved titles of a saga TMDB has no collection for, so it isn't asked again", async () => {
      const { service, sagas, prisma } = withDuneSaga({ "1": "Dune" });
      sagas.readCollection.mockResolvedValue(null);

      await service.listSagas("user-1", { lang: "fr" });

      await vi.waitFor(() =>
        expect(prisma.sagaTranslation.upsert).toHaveBeenCalledWith(
          expect.objectContaining({
            update: {
              title: "Dune Collection",
              memberTitles: { "1": "Saved 1", "2": "Saved 2" },
            },
          }),
        ),
      );
    });

    it("saves nothing when TMDB fails, so the next call tries again", async () => {
      const { service, sagas, prisma } = withDuneSaga({ "1": "Dune" });
      sagas.readCollection.mockRejectedValue(new Error("TMDB down"));

      await service.listSagas("user-1", { lang: "fr" });

      await vi.waitFor(() => expect(sagas.readCollection).toHaveBeenCalled());
      await new Promise((resolve) => setImmediate(resolve));
      expect(prisma.sagaTranslation.upsert).not.toHaveBeenCalled();
    });
  });

  it("reads a saved saga in the viewer's language without asking its source", async () => {
    const { service, prisma, sagas, library } = makeService(true);
    const film = (sourceId: string) => ({
      sagaKey: "TMDB:726871",
      source: "TMDB",
      sourceId,
      type: "MOVIE",
      position: Number(sourceId),
      title: `Saved ${sourceId}`,
      coverUrl: null,
      releaseDate: "2020-01-01",
      format: null,
      episodes: null,
      isAdult: false,
      upcoming: false,
    });
    prisma.saga.findUnique.mockResolvedValue({
      key: "TMDB:726871",
      title: "Dune Collection",
      members: [film("1"), film("2")],
    });
    prisma.sagaTranslation.findMany.mockResolvedValue([
      {
        sagaKey: "TMDB:726871",
        locale: "fr",
        title: "Dune - Saga",
        memberTitles: { "1": "Dune", "2": "Dune : Deuxième partie" },
      },
    ]);
    library.statusesBySourceId.mockResolvedValue(new Map([["1", "COMPLETED"]]));

    const saga = await service.savedSaga("user-1", "TMDB:726871", "fr");

    expect(saga?.title).toBe("Dune - Saga");
    expect(saga?.members.map((m) => [m.title, m.status])).toEqual([
      ["Dune", "COMPLETED"],
      ["Dune : Deuxième partie", null],
    ]);
    expect(sagas.read).not.toHaveBeenCalled();
    expect(sagas.readCollection).not.toHaveBeenCalled();
  });
});
