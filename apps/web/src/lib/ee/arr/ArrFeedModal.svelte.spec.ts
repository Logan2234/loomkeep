import { API_URL } from "#lib/api/client.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { Domain } from "@loomkeep/shared/enums";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import ArrFeedModal from "./ArrFeedModal.svelte";

function withToken() {
  server.use(
    http.get(apiUrl("/users/me/arr-token"), () =>
      HttpResponse.json({ token: "tok" }),
    ),
  );
}

describe("ArrFeedModal", () => {
  it("offers Radarr and Sonarr alone, and says so, where music is off", async () => {
    withToken();
    appConfig.domains = [Domain.MEDIA];

    try {
      renderWithQuery(ArrFeedModal, { onclose: () => {} });

      await screen.findByRole("button", { name: "Sonarr" });
      expect(screen.queryByRole("button", { name: "Lidarr" })).toBeNull();
      expect(
        screen.getByRole("heading", { name: /Radarr/ }).textContent,
      ).not.toMatch(/Lidarr/);
    } finally {
      appConfig.domains = Object.values(Domain);
    }
  });

  it("offers Lidarr alone, and says so, where films and series are off", async () => {
    withToken();
    appConfig.domains = [Domain.MUSIC];

    try {
      renderWithQuery(ArrFeedModal, { onclose: () => {} });

      await screen.findByText(m.settings_arr_copy_pile_albums());
      expect(
        screen.getByRole("heading", { name: /Lidarr/ }).textContent,
      ).not.toMatch(/Radarr/);
      // One tool: nothing to choose.
      expect(screen.queryByRole("button", { name: "Lidarr" })).toBeNull();
    } finally {
      appConfig.domains = Object.values(Domain);
    }
  });

  it("copies a list's own Sonarr link", async () => {
    withToken();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderWithQuery(ArrFeedModal, {
      list: { id: "list-1", title: "Films à télécharger" },
      onclose: () => {},
    });

    await user.click(await screen.findByRole("button", { name: "Sonarr" }));
    await user.click(
      screen.getByRole("button", { name: m.common_copy_link() }),
    );

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${API_URL}/lists/list-1/sonarr.json?token=tok`,
      ),
    );
  });

  it("shows the new links once regenerated, not the revoked ones", async () => {
    let token = "old";
    server.use(
      http.get(apiUrl("/users/me/arr-token"), () =>
        HttpResponse.json({ token }),
      ),
      http.post(apiUrl("/users/me/arr-token/regenerate"), () => {
        token = "new";
        return HttpResponse.json({ token });
      }),
    );
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    const copy = async () =>
      user.click(
        await screen.findByRole("button", { name: m.common_copy_link() }),
      );
    renderWithQuery(ArrFeedModal, { onclose: () => {} });

    await copy();
    expect(writeText).toHaveBeenLastCalledWith(
      `${API_URL}/library/radarr.json?token=old`,
    );
    await user.click(
      screen.getByRole("button", { name: m.common_regenerate() }),
    );
    expect(
      screen.getByText(
        m.settings_arr_regenerate_confirm({
          tools: "Radarr, Sonarr, and Lidarr",
        }),
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.common_regenerate() }),
    );

    await copy();
    expect(writeText).toHaveBeenLastCalledWith(
      `${API_URL}/library/radarr.json?token=new`,
    );
  });

  it("takes one tool at a time", async () => {
    withToken();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderWithQuery(ArrFeedModal, { onclose: () => {} });

    await screen.findByText(m.settings_arr_copy_pile_movies());
    expect(screen.getByText("StevenLu Custom")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Lidarr" }));
    expect(screen.queryByText("StevenLu Custom")).toBeNull();
    expect(screen.getByText(/artists/)).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.common_copy_link() }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${API_URL}/library/lidarr.json?token=tok`,
      ),
    );
  });
});
