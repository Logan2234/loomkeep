import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import * as env from "$app/env/public";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import LegalLinks from "./LegalLinks.svelte";

describe("LegalLinks beta badge", () => {
  afterEach(() => {
    vi.mocked(env).PUBLIC_IS_BETA = undefined;
  });

  // docker-compose.yml defaults the variable to "false": a non-empty string,
  // which a plain truthiness check read as "beta".
  it('stays hidden when PUBLIC_IS_BETA is "false"', () => {
    vi.mocked(env).PUBLIC_IS_BETA = "false";
    render(LegalLinks);

    expect(screen.queryByText(m.common_beta())).toBeNull();
  });

  it('shows when PUBLIC_IS_BETA is "true"', () => {
    vi.mocked(env).PUBLIC_IS_BETA = "true";
    render(LegalLinks);

    expect(screen.getByText(m.common_beta())).toBeTruthy();
  });
});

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
