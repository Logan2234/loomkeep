import { API_URL } from "#lib/api/client.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { Domain } from "@loomkeep/shared/enums";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArrFeedModal from "./ArrFeedModal.svelte";

function withToken() {
  server.use(
    http.get(apiUrl("/users/me/arr-token"), () =>
      HttpResponse.json({ token: "tok" }),
    ),
  );
}

describe("ArrFeedModal", () => {
  afterEach(() => applyUiVersion(false));

  it("gives the pile's Radarr, Sonarr and Lidarr links", async () => {
    withToken();
    renderWithQuery(ArrFeedModal, { onclose: () => {} });

    expect(
      await screen.findByText(`${API_URL}/library/radarr.json?token=tok`),
    ).toBeTruthy();
    expect(
      screen.getByText(`${API_URL}/library/sonarr.json?token=tok`),
    ).toBeTruthy();
    expect(
      screen.getByText(`${API_URL}/library/lidarr.json?token=tok`),
    ).toBeTruthy();
    expect(screen.getByText(m.settings_arr_pile_movies())).toBeTruthy();
    expect(screen.getByText(m.settings_arr_pile_artists())).toBeTruthy();
    expect(screen.getByText(m.settings_arr_pile_body_all())).toBeTruthy();
  });

  it("offers Radarr and Sonarr alone, and says so, where music is off", async () => {
    withToken();
    appConfig.domains = [Domain.MEDIA];

    try {
      renderWithQuery(ArrFeedModal, { onclose: () => {} });

      await screen.findByText(`${API_URL}/library/radarr.json?token=tok`);
      expect(screen.queryByText(m.settings_arr_pile_artists())).toBeNull();
      expect(screen.getByText(m.settings_arr_pile_body())).toBeTruthy();
      expect(screen.queryByText(m.settings_arr_skipped_music())).toBeNull();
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

      await screen.findByText(`${API_URL}/library/lidarr.json?token=tok`);
      expect(
        screen.queryByText(`${API_URL}/library/radarr.json?token=tok`),
      ).toBeNull();
      expect(screen.getByText(m.settings_arr_pile_body_music())).toBeTruthy();
      expect(screen.queryByText(m.settings_arr_skipped())).toBeNull();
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

    await screen.findByText(m.settings_arr_list_series());
    const [, sonarrButton] = screen.getAllByRole("button", {
      name: m.common_copy_link(),
    });
    await user.click(sonarrButton);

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
    renderWithQuery(ArrFeedModal, { onclose: () => {} });

    await screen.findByText(`${API_URL}/library/radarr.json?token=old`);
    await user.click(
      screen.getByRole("button", { name: m.calendar_link_regenerate() }),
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

    expect(
      await screen.findByText(`${API_URL}/library/radarr.json?token=new`),
    ).toBeTruthy();
    expect(
      screen.queryByText(`${API_URL}/library/radarr.json?token=old`),
    ).toBeNull();
  });

  it("takes one tool at a time, in the new interface", async () => {
    applyUiVersion(true);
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
