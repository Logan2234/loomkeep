import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const file = {
  filename: "nightly.sql.age",
  sizeBytes: 2048,
  createdAt: "2026-12-26T03:00:00.000Z",
};

// Deleting asks for a passkey: put off, its window opened seconds later, on
// whichever page was there by then.
it.each([
  {
    kind: "backup",
    button: m.admin_backup_delete(),
    inventory: {
      files: [{ ...file, id: "b1", status: "AVAILABLE", preRestore: false }],
      orphans: [],
    },
    path: "/admin/backup/files/b1",
  },
  {
    kind: "orphan file",
    button: m.admin_backup_delete_orphan(),
    inventory: { files: [], orphans: [file] },
    path: "/admin/backup/orphans/nightly.sql.age",
  },
])(
  "deletes a $kind as soon as it is confirmed",
  async ({ button, inventory, path }) => {
    const deleted: string[] = [];
    server.use(
      http.get(apiUrl("/admin/backup/files"), () =>
        HttpResponse.json(inventory),
      ),
      http.delete(apiUrl("/admin/backup/*"), ({ request }) => {
        deleted.push(request.url);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(Page, {});

    await user.click(await screen.findByRole("button", { name: button }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: m.common_delete(),
      }),
    );

    await waitFor(() => expect(deleted).toEqual([apiUrl(path)]));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(toast.items).toEqual([]);
  },
);
