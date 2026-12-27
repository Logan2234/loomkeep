import type { UserSummaryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ListEditorsModal from "./ListEditorsModal.svelte";

const person = (username: string, displayName: string): UserSummaryDto => ({
  id: username,
  username,
  displayName,
  profileAccess: "PUBLIC",
  avatarUrl: null,
});

const added = vi.fn();
const removed = vi.fn();
let editors: string[];
const PEOPLE = [
  person("camille", "Camille Roux"),
  person("theo", "Théo Marchand"),
];

beforeEach(() => {
  editors = ["camille"];
  added.mockClear();
  removed.mockClear();
  server.use(
    http.get(apiUrl("/lists/l1/members"), () =>
      HttpResponse.json(
        PEOPLE.filter((p) => editors.includes(p.id)).map((user) => ({
          user,
          createdAt: "2026-09-12T10:00:00Z",
        })),
      ),
    ),
    http.get(apiUrl("/lists/l1/members/candidates"), () =>
      HttpResponse.json(PEOPLE.filter((p) => !editors.includes(p.id))),
    ),
    http.post(apiUrl("/lists/l1/members"), async ({ request }) => {
      const { username } = (await request.json()) as { username: string };
      added(username);
      editors.push(username);
      return HttpResponse.json({}, { status: 201 });
    }),
    http.delete(apiUrl("/lists/l1/members/:userId"), ({ params }) => {
      removed(params.userId);
      editors = editors.filter((id) => id !== params.userId);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

function open() {
  renderWithQuery(ListEditorsModal, {
    listId: "l1",
    owner: person("bob", "Bob Durand"),
    onClose: vi.fn(),
  });
  return userEvent.setup();
}

const row = (name: RegExp) => screen.findByRole("button", { name });
const pressed = async (name: RegExp) =>
  (await row(name)).getAttribute("aria-pressed");

describe("ListEditorsModal", () => {
  it("shows who can edit, and lets a friend in with one press", async () => {
    const user = open();
    expect(await pressed(/Camille/)).toBe("true");
    expect(await pressed(/Théo/)).toBe("false");

    await user.click(await row(/Théo/));

    await waitFor(() => expect(added).toHaveBeenCalledWith("theo"));
    await waitFor(async () => expect(await pressed(/Théo/)).toBe("true"));
  });

  it("removes an editor once the undo toast leaves", async () => {
    const user = open();
    await user.click(await row(/Camille/));

    expect(await pressed(/Camille/)).toBe("false");
    expect(removed).not.toHaveBeenCalled();

    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(removed).toHaveBeenCalledWith("camille"));
  });

  it("keeps an editor pressed twice, without calling the API", async () => {
    const user = open();
    await user.click(await row(/Camille/));
    await user.click(await row(/Camille/));

    expect(await pressed(/Camille/)).toBe("true");
    expect(removed).not.toHaveBeenCalled();
  });

  it("finds a friend by name", async () => {
    const user = open();
    await row(/Camille/);

    await user.type(
      screen.getByRole("searchbox", { name: m.list_members_search() }),
      "théo",
    );

    expect(screen.queryByText("Camille Roux")).toBeNull();
    expect(screen.queryByText("Bob Durand")).toBeNull();
    expect(screen.getByText("Théo Marchand")).toBeTruthy();
  });
});
