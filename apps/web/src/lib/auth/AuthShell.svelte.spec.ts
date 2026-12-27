import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import AuthShell from "./AuthShell.svelte";

const children = createRawSnippet(() => ({ render: () => "<div></div>" }));

function renderShell(page: string) {
  renderWithQuery(AuthShell, { tagline: "Tagline", page, children });
}

beforeEach(() => {
  server.use(
    http.get(apiUrl("/showcase"), () => HttpResponse.json({ posters: [] })),
  );
});

afterEach(() => {
  appConfig.instanceName = "";
  appConfig.welcomeMessage = "";
});

describe("sign-in pages of an instance", () => {
  it("carry Loomkeep's name until the instance has its own", () => {
    renderShell("/login");

    expect(screen.getAllByText(m.common_loomkeep()).length).toBeGreaterThan(0);
  });

  it("show the instance's name instead of Loomkeep's", () => {
    appConfig.instanceName = "Chez Camille";
    renderShell("/login");

    expect(screen.getAllByText("Chez Camille").length).toBeGreaterThan(0);
    expect(screen.queryByText(m.common_loomkeep())).toBeNull();
  });

  it.each(["/login", "/register"])("show the welcome message on %s", (page) => {
    appConfig.welcomeMessage = "Réservé à la famille.";
    renderShell(page);

    expect(screen.getByText("Réservé à la famille.")).toBeTruthy();
  });

  it("keep the welcome message off the password pages", () => {
    appConfig.welcomeMessage = "Réservé à la famille.";
    renderShell("/forgot-password");

    expect(screen.queryByText("Réservé à la famille.")).toBeNull();
  });
});
