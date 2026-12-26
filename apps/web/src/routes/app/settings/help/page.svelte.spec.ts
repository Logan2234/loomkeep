import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { FEEDBACK_BUG_REPORTS_URL } from "#lib/constants/external-links.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HelpPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

describe("Help & Feedback, V2", () => {
  const { version, supportEmail } = appConfig;

  beforeEach(() => {
    applyUiVersion(true);
    visit("/app/settings/help");
    appConfig.version = "1.17.0";
    auth.user = { username: "lea", feedbackWidget: true } as UserDto;
  });
  afterEach(() => {
    applyUiVersion(false);
    Object.assign(appConfig, { version, supportEmail });
    auth.user = null;
  });

  it("opens other sites beside Loomkeep, and its own pages in it", () => {
    renderWithQuery(HelpPage, {});

    const bug = screen.getByRole("link", {
      name: new RegExp(m.common_report_bug()),
    });
    expect(bug.getAttribute("href")).toBe(FEEDBACK_BUG_REPORTS_URL);
    expect(bug.getAttribute("target")).toBe("_blank");
    const shortcuts = screen.getByRole("link", {
      name: new RegExp(m.settings_shortcuts_title()),
    });
    expect(shortcuts.getAttribute("target")).toBeNull();
  });

  it("copies what a bug report needs, exactly as shown", async () => {
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderWithQuery(HelpPage, {});

    await user.click(screen.getByRole("button", { name: m.common_copy() }));
    const [copied] = writeText.mock.calls[0];
    expect(copied).toContain("1.17.0");
    expect(
      screen.getByText(m.settings_help_technical_hint({ info: copied }), {
        exact: false,
      }),
    ).toBeTruthy();
  });

  it("gives a self-hosted instance its admin instead of loomkeep.app's status", () => {
    appConfig.supportEmail = "admin@example.com";
    renderWithQuery(HelpPage, {});

    expect(
      screen
        .getByRole("link", { name: /admin@example\.com/ })
        .getAttribute("href"),
    ).toBe("mailto:admin@example.com");
    expect(screen.queryByText(m.settings_help_status())).toBeNull();
  });
});
