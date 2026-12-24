import type { WorkThreadDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it } from "vitest";
import ChatWorkList from "./ChatWorkList.svelte";

const thread = (
  targetId: string,
  title: string,
  over: Partial<WorkThreadDto> = {},
): WorkThreadDto => ({
  targetType: "MEDIA",
  targetId,
  title,
  kind: "SERIES",
  seasonNumber: null,
  episodeNumber: null,
  imageUrl: null,
  href: null,
  unread: 0,
  lastReadAt: null,
  muted: false,
  pinned: false,
  canParticipate: true,
  lastActivityAt: "2026-10-07T10:00:00.000Z",
  lastComment: null,
  ...over,
});

afterEach(() => applyUiVersion(false));

it("finds a work's discussion by its title in the V2", async () => {
  applyUiVersion(true);
  server.use(
    http.get(apiUrl("/chat/works"), () =>
      HttpResponse.json([
        thread("a", "The Bear", { seasonNumber: 3, episodeNumber: 7 }),
        thread("b", "Amélie"),
      ]),
    ),
  );
  renderWithQuery(ChatWorkList, { onselect: () => {} });

  expect(
    await screen.findByText(m.media_episode_place({ season: 3, episode: 7 })),
  ).toBeTruthy();
  const field = screen.getByRole("textbox", { name: m.reviews_search() });
  const user = userEvent.setup();
  await user.type(field, "amelie");
  expect(screen.queryByText("The Bear")).toBeNull();
  expect(screen.getByText("Amélie")).toBeTruthy();

  await user.type(field, "x");
  expect(screen.getByText(m.common_no_results())).toBeTruthy();
});
