import type { LibraryItemView } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LibraryBulkBar from "./LibraryBulkBar.svelte";

const pick = (status: string, choices: string[]) =>
  ({
    status: { value: status, label: status, cls: "" },
    statusChoices: choices.map((value) => ({ value, label: value })),
  }) as unknown as LibraryItemView;

const seen = pick("COMPLETED", ["COMPLETED", "REWATCHING"]);
const underWay = pick("REWATCHING", ["REWATCHING", "COMPLETED"]);
const film = pick("COMPLETED", ["COMPLETED", "DROPPED"]);

async function rewatchItem(picked: LibraryItemView[] | null, count: number) {
  const user = userEvent.setup();
  renderWithQuery(LibraryBulkBar, {
    count,
    picked,
    bulk: {
      statusOptions: [
        {
          value: "REWATCHING",
          label: "Rewatch",
          hint: (of) => (of ? `${of.eligible} of ${of.count}` : "some"),
        },
      ],
      ownershipOptions: [],
      ownershipSources: {},
      update: vi.fn(),
      remove: vi.fn(),
    },
    busy: false,
    onUpdate: vi.fn(),
    onRemove: vi.fn(),
    onExit: vi.fn(),
  });
  await user.click(screen.getByRole("button", { name: m.common_status() }));
  return screen.getByRole<HTMLButtonElement>("menuitem", { name: /Rewatch/ });
}

describe("a status only some of the selection can take", () => {
  beforeEach(() => {
    server.use(
      http.get(apiUrl("/lists/editable"), () => HttpResponse.json([])),
    );
  });

  it("counts the works it would change, not those already there", async () => {
    const item = await rewatchItem([seen, underWay, film], 3);
    expect(item.textContent).toContain("1 of 3");
    expect(item.disabled).toBe(false);
  });

  it("can't be picked when it would change nothing", async () => {
    expect((await rewatchItem([underWay, film], 2)).disabled).toBe(true);
  });

  it("stays available when the selection isn't all loaded", async () => {
    const item = await rewatchItem(null, 400);
    expect(item.textContent).toContain("some");
    expect(item.disabled).toBe(false);
  });

  it("says nothing more when every work can take it", async () => {
    expect((await rewatchItem([seen], 1)).textContent.trim()).toBe("Rewatch");
  });
});
