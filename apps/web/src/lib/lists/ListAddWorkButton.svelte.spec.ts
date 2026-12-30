import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ListAddWorkButton from "./ListAddWorkButton.svelte";

const SEARCH_WIDTH = 416;
const SCREEN = 768;

/** Opens the search from a button standing `left` px from the screen's edge. */
async function openFrom(left: number): Promise<HTMLElement> {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(left, 0, 120, 48),
  );
  renderWithQuery(ListAddWorkButton, {
    listId: "l1",
    title: "Tops",
    inList: new Set<string>(),
    placement: "start",
  });
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: m.common_add() }));
  await screen.findByRole("option", { name: /Heat/ });
  return screen.getByRole("dialog");
}

describe("ListAddWorkButton", () => {
  const compact = layout.compact;
  beforeEach(() => {
    layout.compact = false;
    server.use(
      http.get(apiUrl("/search/works/recent"), () =>
        HttpResponse.json([
          {
            kind: "MOVIE",
            title: "Heat",
            year: 1995,
            imageUrl: null,
            href: "/app/media/movie/949",
          },
        ]),
      ),
    );
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(
      SEARCH_WIDTH,
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      SCREEN,
    );
  });
  afterEach(() => {
    layout.compact = compact;
    vi.restoreAllMocks();
  });

  it("slides the search back onto the screen", async () => {
    const search = await openFrom(500);
    // 500 + 416 runs past 768 less its 16px margin, by 164.
    expect(search.style.left).toBe("-164px");
  });

  it("leaves it under the button where there is room", async () => {
    const search = await openFrom(100);
    expect(search.style.left).toBe("");
  });
});
