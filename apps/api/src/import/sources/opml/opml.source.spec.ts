import { Logger } from "@nestjs/common";
import { vi } from "vitest";
import type { PodcastItemService } from "../../../podcasts/podcast-item.service";
import type { PodcastIndexProvider } from "../../../podcasts/providers/podcast-index.provider";
import type { ProviderPodcastFeeds } from "../../../podcasts/providers/podcast-provider.types";
import type { PrismaService } from "../../../prisma/prisma.service";
import { OpmlImportSource } from "./opml.source";

const progress = { setTotal: vi.fn(), tick: vi.fn() };

const show = (
  sourceId: string,
  title: string,
  ...feedUrls: string[]
): ProviderPodcastFeeds => ({
  summary: {
    source: "PODCAST_INDEX",
    sourceId,
    title,
    author: `${title}'s author`,
    coverUrl: null,
  },
  feedUrls,
});

function build({
  byTitle = {},
  byTerm = {},
  tracked = [],
}: {
  byTitle?: Record<string, ProviderPodcastFeeds[]>;
  byTerm?: Record<string, ProviderPodcastFeeds[]>;
  tracked?: string[];
}) {
  const searchByTitle = vi.fn(async (q: string) => byTitle[q] ?? []);
  const searchByTerm = vi.fn(async (q: string) => byTerm[q] ?? []);
  const upsertFromSource = vi.fn(async (_source: string, id: string) => ({
    id: `item-${id}`,
  }));
  const upsert = vi.fn();
  const source = new OpmlImportSource(
    {
      podcastExternalId: {
        findMany: vi
          .fn()
          .mockResolvedValue(tracked.map((externalId) => ({ externalId }))),
      },
      podcastEntry: { upsert },
    } as unknown as PrismaService,
    { searchByTitle, searchByTerm } as unknown as PodcastIndexProvider,
    { upsertFromSource } as unknown as PodcastItemService,
  );
  return { source, searchByTitle, searchByTerm, upsertFromSource, upsert };
}

const feed = (title: string, url = `https://example.org/${title}`) => ({
  title,
  url,
});

describe("OpmlImportSource", () => {
  it("tells shows of one title apart by their address, which stays here", async () => {
    const secret = "https://example.org/daily?auth=secret";
    const { source, searchByTitle, searchByTerm } = build({
      byTitle: {
        Daily: [
          show("other", "Daily", "https://example.org/other"),
          show("mine", "Daily", secret),
        ],
        Twins: [show("a", "Twins"), show("b", "Twins")],
        Alone: [show("alone", "Alone", "https://moved.example.org")],
      },
    });

    const plan = await source.buildPlan(
      "u1",
      [feed("Daily", secret), feed("Twins"), feed("Alone"), feed("Unknown")],
      progress,
    );

    expect(plan.groups[0].items.map((i) => i.match?.sourceId)).toEqual([
      "mine",
      undefined,
      "alone",
      undefined,
    ]);
    expect(plan.counts).toEqual({
      total: 4,
      matched: 2,
      unresolved: 2,
      apiErrors: 0,
    });
    expect(
      JSON.stringify([searchByTitle.mock.calls, searchByTerm.mock.calls, plan]),
    ).not.toContain("secret");
  });

  it("finds a show renamed in the app by its address among close titles", async () => {
    const { source } = build({
      byTerm: {
        "Radio lab": [
          show("close", "Radio Lab Tapes", "https://example.org/tapes"),
          show("radiolab", "Radiolab", "http://www.example.org/Radio lab/"),
        ],
      },
    });

    const plan = await source.buildPlan("u1", [feed("Radio lab")], progress);

    expect(plan.groups[0].items[0]).toMatchObject({
      title: "Radiolab",
      sourceTitle: "Radio lab",
      defaultStatus: "LISTENING",
      context: { kind: "podcast", author: "Radiolab's author" },
    });
  });

  it("marks a show already followed, and one an outage kept from being read", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const { source, searchByTitle } = build({ tracked: ["mine"] });
    searchByTitle
      .mockResolvedValueOnce([show("mine", "Mine")])
      .mockRejectedValueOnce(new Error("down"));

    const plan = await source.buildPlan(
      "u1",
      [feed("Mine"), feed("Later")],
      progress,
    );

    expect(plan.groups[0].items).toMatchObject([
      { alreadyInLibrary: true, include: false },
      { match: null, apiError: true },
    ]);
    expect(plan.counts).toMatchObject({ unresolved: 0, apiErrors: 1 });
    vi.restoreAllMocks();
  });

  it("follows the shows kept from today, and counts one show once", async () => {
    const { source, upsert, upsertFromSource } = build({
      byTitle: {
        Free: [show("one", "Free")],
        Paid: [show("one", "Free", "https://example.org/Paid")],
        Later: [show("later", "Later")],
        Broken: [show("broken", "Broken")],
      },
    });
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const feeds = [feed("Free"), feed("Paid"), feed("Later"), feed("Broken")];
    const plan = await source.buildPlan("u1", feeds, progress);
    upsertFromSource.mockImplementation(async (_source, id) => {
      if (id === "broken") throw new Error("gone");
      return { id: `item-${id}` };
    });

    const report = await source.commit(
      "u1",
      feeds,
      plan,
      {
        include: new Set(["feed-0", "feed-1", "feed-2", "feed-3"]),
        statuses: new Map([["feed-2", "TO_LISTEN"]]),
        overrides: new Map(),
        overwrite: false,
      },
      progress,
    );

    expect(upsert.mock.calls.map(([args]) => args.create)).toEqual([
      expect.objectContaining({
        podcastItemId: "item-one",
        status: "LISTENING",
        startedAt: expect.any(Date),
      }),
      expect.objectContaining({ podcastItemId: "item-one" }),
      expect.objectContaining({ status: "TO_LISTEN", startedAt: null }),
    ]);
    expect(report.tiles).toEqual([
      { id: "podcasts", value: 2 },
      { id: "failed", value: 1 },
    ]);
    vi.restoreAllMocks();
  });
});
