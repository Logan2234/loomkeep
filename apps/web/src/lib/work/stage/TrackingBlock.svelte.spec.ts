import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { focusField } from "#lib/test/field.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TrackingBlock from "./TrackingBlock.svelte";

beforeEach(() => {
  auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
});

afterEach(() => {
  auth.user = null;
});

it("shows the note formatted, its headings under the block's own", () => {
  renderWithQuery(TrackingBlock, {
    note: "# Saison 2\n**Mieux** que S01E03",
    seriesHref: "/app/media/series/95396",
    placeholder: "",
    onNoteChange: vi.fn(),
  });

  expect(
    screen.getByRole("heading", { level: 3, name: "Saison 2" }),
  ).toBeTruthy();
  expect(screen.getByText("Mieux").closest("strong")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "S01E03" }).getAttribute("href"),
  ).toBe("/app/media/series/95396#s1e3");
});

it("ticks the note's boxes in place, each from the last", async () => {
  const user = userEvent.setup();
  const onNoteChange = vi.fn();
  renderWithQuery(TrackingBlock, {
    note: "À revoir\n- [ ] Pilote\n- [ ] Final",
    placeholder: "",
    onNoteChange,
  });

  await user.click(screen.getByRole("checkbox", { name: "Pilote" }));
  await user.click(screen.getByRole("checkbox", { name: "Final" }));

  expect(onNoteChange).toHaveBeenLastCalledWith(
    "À revoir\n- [x] Pilote\n- [x] Final",
  );
});

it("writes the note where it stands, and shows it at once on leaving", async () => {
  const user = userEvent.setup();
  const onNoteChange = vi.fn();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  renderWithQuery(TrackingBlock, { note: null, placeholder: "", onNoteChange });

  await user.click(
    screen.getByRole("button", { name: m.tracking_write_note() }),
  );
  const box = await screen.findByRole("textbox", { name: m.notefield_label() });
  await focusField(box);
  await user.type(box, "Chapitre 8", { skipClick: true });
  box.blur();

  await waitFor(() => expect(onNoteChange).toHaveBeenCalledWith("Chapitre 8"));
  // The entry hasn't come back yet: `note` is still null.
  expect(await screen.findByText("Chapitre 8")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("opens the note from its text, but leaves its links alone", async () => {
  const user = userEvent.setup();
  renderWithQuery(TrackingBlock, {
    note: "Mieux que S01E03",
    seriesHref: "/app/media/series/95396",
    placeholder: "",
    onNoteChange: vi.fn(),
  });
  const link = screen.getByRole("link", { name: "S01E03" });
  link.addEventListener("click", (event) => event.preventDefault());

  await user.click(link);
  expect(screen.queryByRole("textbox")).toBeNull();

  await user.click(screen.getByText(/Mieux que/));
  expect(await screen.findByRole("textbox")).toBeTruthy();
});
