import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import LegalLinks from "./LegalLinks.svelte";

// The version link in the settings is what unlocks a hidden achievement: for a
// member only, the sign-in pages show it too.
describe("LegalLinks version link", () => {
  afterEach(() => {
    auth.user = null;
  });

  it("tells the API a member opened it, not a visitor", async () => {
    const told = vi.fn();
    server.use(
      http.post(apiUrl("/achievements/signals/version-link"), () => {
        told();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(LegalLinks);
    const link = screen.getByText(/^Loomkeep/).closest("a")!;

    await fireEvent.click(link);
    auth.user = { id: "u1" } as UserDto;
    await fireEvent.click(link);

    await waitFor(() => expect(told).toHaveBeenCalledOnce());
  });
});
