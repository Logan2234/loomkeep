import { vi } from "vitest";
import type { CalendarEntryResponseDto } from "../library/dto/calendar-entry-response.dto";
import { MediaBrowseService } from "../media/media-browse.service";
import type { HomeScreenWidgetPart } from "./home-screen-widget.types";
import { HomeScreenWidgetsService } from "./home-screen-widgets.service";

const album: CalendarEntryResponseDto = {
  mediaItem: null,
  game: null,
  album: {
    id: "m1",
    sourceId: "mbid-1",
    title: "Discovery",
    artists: ["Daft Punk"],
    coverUrl: null,
  },
  entryId: "e1",
  episodeAlertsMuted: false,
  episodesBehind: 0,
  seasonNumber: null,
  episodeNumber: null,
  episodeTitle: null,
  releasePrecision: "MONTH",
  airDate: "2099-03-01T00:00:00.000Z",
};

function releasesFor(
  parts: HomeScreenWidgetPart[],
  domains = ["MEDIA", "MUSIC"],
) {
  const service = new HomeScreenWidgetsService(
    {} as never,
    {} as unknown as MediaBrowseService,
    {} as never,
    { getEnabledDomains: vi.fn().mockResolvedValue(domains) } as never,
    {} as never,
    {} as never,
    { getCalendar: vi.fn().mockResolvedValue([album]) } as never,
    {} as never,
  );
  return service.feed("u1", new Set(parts)).then((feed) => feed.releases);
}

describe("HomeScreenWidgetsService · album releases (MUS-34)", () => {
  it("sends an album to an app that says it can draw one", async () => {
    await expect(releasesFor(["releases", "albumReleases"])).resolves.toEqual([
      {
        kind: "ALBUM",
        title: "Discovery",
        coverUrl: null,
        path: "/app/music/mbid-1",
        seasonNumber: null,
        episodeNumber: null,
        airDate: "2099-03-01T00:00:00.000Z",
        releasePrecision: "MONTH",
      },
    ]);
  });

  it("keeps albums from an older app, which would draw one as an episode", async () => {
    await expect(releasesFor(["releases"])).resolves.toEqual([]);
  });

  it("keeps them out while the account has music off", async () => {
    await expect(
      releasesFor(["releases", "albumReleases"], ["MEDIA"]),
    ).resolves.toEqual([]);
  });
});
