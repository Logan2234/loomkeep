import type { UpdateUserDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AlertGrid from "./AlertGrid.svelte";

let patched: UpdateUserDto | null;

beforeEach(() => {
  patched = null;
  auth.user = {
    id: "u1",
    alertPrefs: { COMMENT_REPLY: { push: true } },
  } as unknown as UserDto;
  server.use(
    http.patch(apiUrl("/users/me"), async ({ request }) => {
      patched = (await request.json()) as UpdateUserDto;
      return HttpResponse.json({
        ...auth.user,
        alertPrefs: patched.alertPrefs,
      });
    }),
  );
});

const props = {
  anchor: "activity-alerts",
  title: "Activity",
  description: "",
  columns: ["bell", "push"] as ("bell" | "push")[],
  groups: [
    {
      label: "Comments",
      alerts: [
        { key: "COMMENT_REPLY" as const, label: "Replies" },
        { key: "API_KEYS_REVIEW" as const, label: "API keys to review" },
      ],
    },
    {
      label: "Follows",
      alerts: [{ key: "FOLLOW" as const, label: "New followers" }],
    },
  ],
};

const pushSwitch = (label: string) =>
  screen.queryByRole<HTMLButtonElement>("switch", {
    name: `${label} · ${m.settings_communications_push()}`,
  });

describe("AlertGrid", () => {
  it("ties each cell to its channel, group and alert headers", () => {
    renderWithQuery(AlertGrid, props);

    const cell = pushSwitch("Replies")!.closest("td")!;
    const headers = cell.headers
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent?.trim());

    expect(headers).toEqual([
      m.settings_communications_push(),
      "Comments",
      "Replies",
    ]);
  });

  it("shows each alert's own choice, falling back to its default", () => {
    renderWithQuery(AlertGrid, props);

    expect(pushSwitch("Replies")?.getAttribute("aria-checked")).toBe("true");
    expect(pushSwitch("New followers")?.getAttribute("aria-checked")).toBe(
      "false",
    );
  });

  it("offers no push for an alert that never pushes", () => {
    renderWithQuery(AlertGrid, props);

    expect(pushSwitch("API keys to review")).toBeNull();
  });

  it("saves just the flipped alert and channel", async () => {
    const user = userEvent.setup();
    renderWithQuery(AlertGrid, props);

    await user.click(pushSwitch("New followers")!);

    await waitFor(() =>
      expect(patched).toEqual({ alertPrefs: { FOLLOW: { push: true } } }),
    );
  });

  it("names each section for the rows under it", () => {
    renderWithQuery(AlertGrid, props);

    expect(screen.getByRole("rowheader", { name: "Comments" })).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Follows" })).toBeTruthy();
  });

  it("keeps the push choices but locks them while no device receives push", () => {
    renderWithQuery(AlertGrid, { ...props, pushBlocked: true });

    const replies = pushSwitch("Replies")!;
    expect(replies.disabled).toBe(true);
    expect(replies.getAttribute("aria-checked")).toBe("true");
  });
});

describe("AlertGrid on a phone, in the V2", () => {
  beforeEach(() => {
    applyUiVersion(true);
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList);
  });
  afterEach(() => {
    applyUiVersion(false);
    vi.restoreAllMocks();
  });

  it("gives each alert a tile with a button per channel it can use", async () => {
    const user = userEvent.setup();
    renderWithQuery(AlertGrid, props);

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(pushSwitch("Replies")?.getAttribute("aria-checked")).toBe("true");
    expect(pushSwitch("API keys to review")).toBeNull();

    await user.click(pushSwitch("New followers")!);

    await waitFor(() =>
      expect(patched).toEqual({ alertPrefs: { FOLLOW: { push: true } } }),
    );
  });

  it("locks the push buttons while no device receives push", () => {
    renderWithQuery(AlertGrid, { ...props, pushBlocked: true });

    expect(pushSwitch("Replies")!.disabled).toBe(true);
  });
});
