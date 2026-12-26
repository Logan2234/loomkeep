import type { HomeLayoutBody, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { HOME_WIDGETS } from "#lib/home/widgets.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import HomeLayoutEditor from "./HomeLayoutEditor.svelte";

let saved: string[][];

beforeEach(() => {
  saved = [];
  // The plan drawn when the page's own grid doesn't fit: widgets as tiles,
  // without their data.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  auth.user = {
    id: "u1",
    username: "alice",
    enabledDomains: [],
    homeLayout: {
      widgets: [
        { id: "a", type: "note", x: 0, y: 0, w: 4, h: 4 },
        { id: "b", type: "onThisDay", x: 4, y: 0, w: 6, h: 5 },
        // Its domain is off: kept, never shown.
        { id: "c", type: "gamesPlaying", x: 0, y: 5, w: 6, h: 5 },
      ],
    },
  } as unknown as UserDto;
  server.use(
    http.put(apiUrl("/users/me/home-layout"), async ({ request }) => {
      const body = (await request.json()) as HomeLayoutBody;
      saved.push(body.widgets.map((w) => w.id));
      return HttpResponse.json({ ...auth.user, homeLayout: body });
    }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  auth.user = null;
});

const button = (name: string) => screen.findByRole("button", { name });
const removeNote = () =>
  button(m.home_editor_remove({ name: HOME_WIDGETS.note.title() }));

it("saves each change made on the home itself, and undoes it", async () => {
  const ondone = vi.fn();
  renderWithQuery(HomeLayoutEditor, { ondone });

  await fireEvent.click(await removeNote());
  await waitFor(() => expect(saved).toEqual([["b", "c"]]));

  await fireEvent.click(await button(m.common_undo()));
  await waitFor(() =>
    expect(saved).toEqual([
      ["b", "c"],
      ["a", "b", "c"],
    ]),
  );
  expect(await removeNote()).toBeTruthy();

  await fireEvent.click(await button(m.common_finish()));
  await waitFor(() => expect(ondone).toHaveBeenCalledOnce());
});

it("waits for a widget before saving a page left empty", async () => {
  renderWithQuery(HomeLayoutEditor, { ondone: vi.fn() });

  await fireEvent.click(await button(m.common_more_actions()));
  await fireEvent.click(
    await screen.findByRole("menuitem", { name: m.home_editor_remove_all() }),
  );

  expect(await screen.findByText(m.home_editor_needs_widget())).toBeTruthy();
  expect(saved).toEqual([]);
});

it("still saves nothing by itself from the settings", async () => {
  renderWithQuery(HomeLayoutEditor, {});

  await fireEvent.click(await removeNote());

  expect(await screen.findByText(m.home_editor_unsaved())).toBeTruthy();
  expect(screen.queryByRole("button", { name: m.common_undo() })).toBeNull();
  expect(saved).toEqual([]);
});

it("applies a widget's settings beside it, and undoes them", async () => {
  auth.user = {
    ...auth.user,
    homeLayout: {
      widgets: [
        {
          id: "k",
          type: "dividerHorizontal",
          x: 0,
          y: 0,
          w: 4,
          h: 1,
          config: { text: "Tonight" },
        },
        { id: "l", type: "myLists", x: 0, y: 1, w: 4, h: 5 },
      ],
    },
  } as unknown as UserDto;
  renderWithQuery(HomeLayoutEditor, { ondone: vi.fn() });
  const name = HOME_WIDGETS.myLists.title();
  const gear = await button(m.home_editor_configure({ name }));

  gear.focus();
  await fireEvent.click(gear);
  await fireEvent.click(await button(m.common_name()));
  await waitFor(() => expect(saved).toHaveLength(1));
  const chosen = () =>
    screen
      .getByRole("button", { name: m.common_name() })
      .getAttribute("aria-pressed");
  expect(chosen()).toBe("true");

  await fireEvent.click(await button(m.common_undo()));
  await waitFor(() => expect(chosen()).toBe("false"));

  await fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(gear);
});
