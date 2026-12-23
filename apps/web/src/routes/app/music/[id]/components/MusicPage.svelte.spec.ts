import type {
  MusicDetailDto,
  MusicEntryDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MusicPage from "./MusicPage.svelte";

const DETAIL: MusicDetailDto = {
  source: "MUSICBRAINZ",
  sourceId: "album",
  title: "Contrejour",
  artists: ["Nuit Pâle"],
  artistRefs: [],
  year: 2013,
  coverUrl: null,
  genres: [],
  albumType: "Album",
  trackCount: 1,
  releaseDate: "2013-05-17",
  releaseDatePrecision: "day",
  upcoming: false,
  disambiguation: null,
  externalLinks: [],
  listenLinks: [],
  label: null,
  catalogNumber: null,
  tracks: [
    { position: 1, title: "Dernier métro", durationMs: 1000, recordingId: "r" },
  ],
  totalDurationMs: null,
  commentTargetId: null,
  entry: null,
};

const ENTRY: MusicEntryDto = {
  id: "entry",
  album: {
    id: "item",
    title: "Contrejour",
    artists: ["Nuit Pâle"],
    coverUrl: null,
    canonicalSource: "MUSICBRAINZ",
    sourceId: "album",
    releaseYear: 2013,
    albumType: "Album",
  },
  status: "TO_LISTEN",
  rating: null,
  notes: null,
  favorite: false,
  startedAt: null,
  finishedAt: null,
  relistens: [],
  favoriteTrackIds: [],
  createdAt: "2026-10-01T00:00:00Z",
  ownershipStatus: "NONE",
  ownershipSource: null,
  lentOut: false,
  loanActive: false,
  loanPerson: null,
  loanSince: null,
  releaseAlertsEnabled: false,
};

const LISTENED: MusicEntryDto = {
  ...ENTRY,
  status: "LISTENED",
  finishedAt: "2026-01-17T12:00:00Z",
  relistens: ["2026-04-02", "2026-03-02", "2026-02-02"].map((day) => ({
    id: day,
    finishedAt: `${day}T12:00:00Z`,
  })),
};

beforeEach(() => {
  applyUiVersion(true);
  server.use(http.get(apiUrl("/reviews/*"), () => HttpResponse.json(null)));
});
afterEach(() => applyUiVersion(false));

function renderPage(
  entry: MusicEntryDto | null,
  { detail = DETAIL, scanned = null as null | { format: string } } = {},
) {
  const handlers = {
    onToggleStar: vi.fn(),
    onAdd: vi.fn(),
    onPatch: vi.fn(),
    onRemove: vi.fn(),
    onRelisten: vi.fn(),
    onRemoveRelisten: vi.fn(),
    onRemoveFirstListen: vi.fn(),
    onToggleAlerts: vi.fn(),
    onShare: vi.fn(),
    onEnlarge: vi.fn(),
  };
  const onScanned = vi.fn();
  renderWithQuery(MusicPage, {
    detail,
    entry,
    saving: false,
    reviewMeta: "",
    listenLinks: detail.listenLinks,
    wikipedia: null,
    extraCoverImages: [],
    creditsByRecording: new Map(),
    isStarred: () => false,
    scanned: scanned && { ...scanned, onAdd: onScanned },
    discography: createRawSnippet(() => ({ render: () => "<i></i>" })),
    ...handlers,
  });
  return { ...handlers, onScanned, user: userEvent.setup() };
}

const button = (name: string) => screen.getAllByRole("button", { name })[0];
const star = () =>
  screen.queryByRole("button", {
    name: m.music_star_track({ title: "Dernier métro" }),
  });

describe("MusicPage", () => {
  it("marks an album listened to", async () => {
    const { user, onPatch, onRelisten } = renderPage(ENTRY);
    await user.click(button(m.music_mark_listened()));
    expect(onPatch).toHaveBeenCalledExactlyOnceWith({ status: "LISTENED" });
    expect(onRelisten).not.toHaveBeenCalled();
  });

  it("removes any listen, the older ones unfolded first", async () => {
    const { user, onRelisten, onRemoveRelisten, onRemoveFirstListen } =
      renderPage(LISTENED);

    await user.click(button(m.work_listened_again()));
    expect(onRelisten).toHaveBeenCalledOnce();

    const first = { name: m.music_delete_first_listen() };
    expect(screen.queryByRole("button", first)).toBeNull();
    await user.click(button(m.music_delete_relisten()));
    expect(onRemoveRelisten).toHaveBeenCalledExactlyOnceWith("2026-04-02");

    await user.click(button(m.common_view_all()));
    await user.click(screen.getByRole("button", first));
    expect(onRemoveFirstListen).toHaveBeenCalledOnce();
  });

  it("stars a track only once the album is in the library", async () => {
    renderPage(null);
    expect(star()).toBeNull();
    expect(button(m.library_add())).toBeTruthy();
  });

  it("stars a track of a tracked album", async () => {
    const { user, onToggleStar } = renderPage(ENTRY);
    await user.click(star()!);
    expect(onToggleStar).toHaveBeenCalledExactlyOnceWith("r", "Dernier métro");
  });

  it("offers a reminder in place of the listens before the release", async () => {
    const { user, onToggleAlerts } = renderPage(ENTRY, {
      detail: { ...DETAIL, upcoming: true, releaseDatePrecision: "year" },
    });

    expect(
      screen.queryByRole("button", { name: m.music_mark_listened() }),
    ).toBeNull();
    await user.click(button(m.work_notify_me()));
    expect(onToggleAlerts).toHaveBeenCalledOnce();
  });

  it("offers to add the disc just scanned", async () => {
    const { user, onScanned } = renderPage(null, {
      scanned: { format: "Vinyl" },
    });
    const offer = screen.getByRole("region", { name: m.music_scanned_title() });

    expect(
      within(offer).getByText(m.music_scanned_detail({ format: "Vinyl" })),
    ).toBeTruthy();
    await user.click(within(offer).getByRole("button"));
    expect(onScanned).toHaveBeenCalledOnce();
  });
});
