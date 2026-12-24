import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi, type Mock } from "vitest";
import { makeZip } from "../../../../test/make-zip";
import type { MusicItemService } from "../../../music/music-item.service";
import type {
  ListenBrainzListen,
  ListenBrainzProvider,
} from "../../../music/providers/listenbrainz.provider";
import type { MusicBrainzProvider } from "../../../music/providers/musicbrainz.provider";
import type { PrismaService } from "../../../prisma/prisma.service";
import type { CommitDecisions } from "../../import-source";
import {
  API_HISTORY_LIMIT,
  ListenBrainzImportSource,
} from "./listenbrainz.source";

const progress = { setTotal: vi.fn(), tick: vi.fn() };

/** `tracks` listens of one album, a minute apart, ending at `endAt`. */
function session(
  album: string | null,
  tracks: number,
  endAt: number,
  release: string | null = null,
): ListenBrainzListen[] {
  return Array.from({ length: tracks }, (_, i) => ({
    listened_at: endAt - (tracks - 1 - i) * 60,
    track_metadata: {
      track_name: `Track ${i}`,
      artist_name: "Radiohead",
      release_name: `Album ${album ?? release}`,
      mbid_mapping: {
        recording_mbid: `${album ?? release}-rec-${i}`,
        ...(album && { release_group_mbid: album }),
        ...(release && { release_mbid: release }),
      },
    },
  }));
}

interface Mocks {
  listenBrainz: { listenCount: Mock; listensBefore: Mock };
  musicBrainz: { releaseGroupIdForRelease: Mock };
  musicItems: { albumTypes: Mock; upsertFromSource: Mock };
  prisma: {
    musicExternalId: { findMany: Mock };
    musicEntry: {
      findMany: Mock;
      findUnique: Mock;
      create: Mock;
      upsert: Mock;
    };
  };
}

function build(listens: ListenBrainzListen[] = [], count = listens.length) {
  const mocks: Mocks = {
    listenBrainz: {
      listenCount: vi.fn().mockResolvedValue(count),
      // Newest first, as ListenBrainz serves them.
      listensBefore: vi
        .fn()
        .mockResolvedValueOnce(
          [...listens].sort((a, b) => b.listened_at - a.listened_at),
        )
        .mockResolvedValue([]),
    },
    musicBrainz: { releaseGroupIdForRelease: vi.fn().mockResolvedValue(null) },
    musicItems: {
      albumTypes: vi.fn().mockResolvedValue(new Map()),
      upsertFromSource: vi.fn(async (_source, sourceId: string) => ({
        id: `item-${sourceId}`,
      })),
    },
    prisma: {
      musicExternalId: { findMany: vi.fn().mockResolvedValue([]) },
      musicEntry: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        upsert: vi.fn(),
      },
    },
  };
  const source = new ListenBrainzImportSource(
    mocks.prisma as unknown as PrismaService,
    mocks.listenBrainz as unknown as ListenBrainzProvider,
    mocks.musicBrainz as unknown as MusicBrainzProvider,
    mocks.musicItems as unknown as MusicItemService,
  );
  return { source, mocks };
}

async function planOf(source: ListenBrainzImportSource, input = "logan") {
  const parsed = source.parseInput(input);
  const plan = await source.buildPlan("u1", parsed, progress);
  return { parsed, plan };
}

const keysOf = (plan: Awaited<ReturnType<typeof planOf>>["plan"], id: string) =>
  plan.groups.find((g) => g.id === id)?.items.map((i) => i.key) ?? [];

describe("ListenBrainzImportSource", () => {
  it("suggests an album heard through in one session, each such session a listen", async () => {
    const { source } = build([
      ...session("full", 5, 10_000),
      ...session("full", 6, 100_000),
      // Five tracks, but spread over two sessions: never heard through.
      ...session("spread", 3, 200_000),
      ...session("spread", 2, 300_000).map((l) => ({
        ...l,
        track_metadata: {
          ...l.track_metadata,
          mbid_mapping: {
            ...l.track_metadata!.mbid_mapping,
            recording_mbid: `${l.track_metadata!.mbid_mapping!.recording_mbid}-b`,
          },
        },
      })),
    ]);

    const { parsed, plan } = await planOf(source);

    expect(keysOf(plan, "LISTENED")).toEqual(["full"]);
    expect(
      plan.groups.find((g) => g.id === "LISTENED")?.items[0],
    ).toMatchObject({
      defaultStatus: "LISTENED",
      context: { kind: "album", listens: 2, tracksHeard: 6 },
      match: { source: "MUSICBRAINZ", sourceId: "full" },
    });
    expect(parsed.sessions.get("full")).toEqual([
      new Date(10_000_000),
      new Date(100_000_000),
    ]);

    const started = plan.groups.find((g) => g.id === "TO_LISTEN");
    expect(started).toMatchObject({ unchecked: true });
    expect(started?.items.map((i) => i.key)).toEqual(["spread"]);
  });

  it("holds an EP to fewer tracks, leaves singles and brushed-past albums out", async () => {
    const { source, mocks } = build([
      ...session("ep", 3, 10_000),
      ...session("single", 5, 20_000),
      ...session("radio", 2, 30_000),
    ]);
    mocks.musicItems.albumTypes.mockResolvedValue(
      new Map([
        ["ep", { title: "The EP", type: "EP" }],
        ["single", { title: "A Single", type: "Single" }],
      ]),
    );

    const { plan } = await planOf(source);

    expect(keysOf(plan, "LISTENED")).toEqual(["ep"]);
    expect(plan.groups.find((g) => g.id === "LISTENED")?.items[0].title).toBe(
      "The EP",
    );
    expect(keysOf(plan, "TO_LISTEN")).toEqual([]);
  });

  it("reads only the latest listens through the API, and says so", async () => {
    const { source, mocks } = build(session("full", 5, 10_000), 25_000);

    const { plan } = await planOf(source);

    expect(plan.historyLimit).toBe(API_HISTORY_LIMIT);
    expect(mocks.listenBrainz.listensBefore).toHaveBeenNthCalledWith(
      1,
      "logan",
      null,
      1_000,
    );
  });

  it("takes the username from a profile address", async () => {
    const { source, mocks } = build(session("full", 5, 10_000));

    await planOf(source, "https://listenbrainz.org/user/rob%20b/");

    expect(mocks.listenBrainz.listenCount).toHaveBeenCalledWith("rob b");
  });

  it("names an unknown user as such", async () => {
    const { source, mocks } = build();
    mocks.listenBrainz.listenCount.mockResolvedValue(null);

    await expect(planOf(source)).rejects.toMatchObject({
      code: ErrorCode.ImportListenBrainzUserNotFound,
    });
  });

  it("finds the album of an export's editions on MusicBrainz", async () => {
    const lines = [
      ...session(null, 5, 10_000, "edition"),
      // Too little heard to be worth a request.
      ...session(null, 2, 20_000, "other"),
    ];
    const zip = makeZip([
      {
        name: "listens/2025/1.jsonl",
        content: lines.map((l) => JSON.stringify(l)).join("\n"),
      },
    ]);
    const { source, mocks } = build();
    mocks.musicBrainz.releaseGroupIdForRelease.mockResolvedValue("album");

    const { plan } = await planOf(source, zip.toString("base64"));

    expect(mocks.listenBrainz.listenCount).not.toHaveBeenCalled();
    expect(mocks.musicBrainz.releaseGroupIdForRelease).toHaveBeenCalledTimes(1);
    expect(mocks.musicBrainz.releaseGroupIdForRelease).toHaveBeenCalledWith(
      "edition",
    );
    expect(keysOf(plan, "LISTENED")).toEqual(["album"]);
    expect(plan.historyLimit).toBeUndefined();
  });

  it("writes the listened albums with their dates, the others to listen", async () => {
    const { source, mocks } = build([
      ...session("full", 5, 10_000),
      ...session("started", 3, 50_000),
    ]);
    const { parsed, plan } = await planOf(source);
    const decisions: CommitDecisions = {
      include: new Set(["full", "started"]),
      statuses: new Map(),
      overrides: new Map(),
      overwrite: false,
    };

    const report = await source.commit("u1", parsed, plan, decisions, progress);

    expect(mocks.prisma.musicEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "u1",
        musicItemId: "item-full",
        status: "LISTENED",
        finishedAt: new Date(10_000_000),
      }),
    });
    expect(mocks.prisma.musicEntry.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          musicItemId: "item-started",
          status: "TO_LISTEN",
        }),
      }),
    );
    expect(report.tiles).toEqual([
      { id: "albums", value: 2 },
      { id: "listens", value: 1 },
    ]);
  });
});
