import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProfileEditor from "./ProfileEditor.svelte";

const USER = {
  username: "logan",
  displayName: "Logan",
  bio: "Hello.",
  avatarUrl: "/users/1/avatar?v=1",
};

let calls: { method: string; body: unknown }[];

beforeEach(() => {
  calls = [];
  server.use(
    http.patch(apiUrl("/users/me"), async ({ request }) => {
      calls.push({ method: "PATCH", body: await request.json() });
      return HttpResponse.json(USER);
    }),
    http.delete(apiUrl("/users/me/avatar"), () => {
      calls.push({ method: "DELETE", body: null });
      return HttpResponse.json({ ...USER, avatarUrl: null });
    }),
  );
});

describe("ProfileEditor", () => {
  it("shows the profile as it will be, and saves name and photo together", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderWithQuery(ProfileEditor, { user: USER, onSaved, onclose: vi.fn() });

    const name = screen.getByLabelText(m.common_display_name());
    await user.clear(name);
    await user.type(name, "Logan W");
    expect(screen.getByText("Logan W")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.profile_avatar_change() }),
    );
    await user.click(
      screen.getByRole("button", { name: m.profile_photo_remove() }),
    );
    expect(calls).toEqual([]);

    await user.click(
      await screen.findByRole("button", { name: m.common_save() }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(calls).toEqual([
      { method: "PATCH", body: { displayName: "Logan W", bio: "Hello." } },
      { method: "DELETE", body: null },
    ]);
  });

  it("only sends the photo from the welcome tour", async () => {
    const user = userEvent.setup();
    const onclose = vi.fn();
    renderWithQuery(ProfileEditor, {
      user: USER,
      view: "photo" as const,
      photoOnly: true,
      onSaved: vi.fn(),
      onclose,
    });

    await user.click(
      screen.getByRole("button", { name: m.profile_photo_remove() }),
    );
    await waitFor(() => expect(onclose).toHaveBeenCalledOnce());
    expect(calls.map((c) => c.method)).toEqual(["DELETE"]);
  });
});
