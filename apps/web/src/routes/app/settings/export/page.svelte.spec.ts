import { DOMAINS } from "#lib/constants/domains.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { downloadBlob } from "#lib/ui/download.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import ExportPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("#lib/ui/download.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("#lib/ui/download.js")>();
  return { ...actual, downloadBlob: vi.fn() };
});

describe("export, in the V2", () => {
  afterEach(() => applyUiVersion(false));

  it("lists each library with what it holds, and exports the one picked", async () => {
    applyUiVersion(true);
    server.use(
      http.get(apiUrl("/library/domain-counts"), () =>
        HttpResponse.json({ BOOKS: 6 }),
      ),
      http.get(apiUrl("/users/me/export.csv"), ({ request }) =>
        HttpResponse.json({
          csv: new URL(request.url).searchParams.get("domain"),
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(ExportPage, {});

    expect(
      await screen.findByText(m.settings_domain_tracked_many({ count: 6 })),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: `${DOMAINS.BOOKS.label} (CSV)` }),
    );

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledOnce());
    expect(vi.mocked(downloadBlob).mock.calls[0][0]).toBe("BOOKS");
  });
});
