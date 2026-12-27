import type { ListItemDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ListItemNoteModal from "./ListItemNoteModal.svelte";

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

it("says which work and which list the note is for, and saves it", async () => {
  const saved = vi.fn();
  server.use(
    http.patch(apiUrl("/lists/l1/items/i1"), async ({ request }) => {
      saved(await request.json());
      return HttpResponse.json({});
    }),
  );
  renderWithQuery(ListItemNoteModal, {
    listId: "l1",
    listTitle: "Science fiction",
    item: {
      id: "i1",
      targetType: "BOOK",
      note: null,
      target: { title: "Dune", imageUrl: null },
    } as ListItemDto,
    onSaved: vi.fn(),
    onclose: vi.fn(),
  });

  expect(screen.getByRole("dialog", { name: "Dune" })).toBeTruthy();
  expect(
    screen.getByText(m.list_item_note_in({ list: "Science fiction" })),
  ).toBeTruthy();
  await userEvent.type(
    screen.getByRole("textbox", { name: m.list_item_note_label() }),
    "Start here",
  );
  await userEvent.click(screen.getByRole("button", { name: m.common_save() }));

  await waitFor(() =>
    expect(saved).toHaveBeenCalledWith({ note: "Start here" }),
  );
});
