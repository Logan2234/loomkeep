import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RegisterPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

beforeEach(() => {
  visit("/register");
  appConfig.registrationEnabled = true;
});

afterEach(() => {
  instance.hosted = true;
  appConfig.registrationEnabled = false;
  appConfig.termsUrl = "";
  appConfig.privacyUrl = "";
});

const termsBox = () =>
  screen.queryByRole("checkbox", {
    name: new RegExp(m.auth_register_accept_terms_prefix()),
  });
const link = (name: string) => screen.queryByRole("link", { name });

describe("what sign-up asks to accept", () => {
  it("loomkeep.app's own texts on loomkeep.app", () => {
    renderWithQuery(RegisterPage, {});

    expect(termsBox()).toBeTruthy();
    expect(link(m.common_terms())?.getAttribute("href")).toBe(
      "/legal/terms-of-service",
    );
  });

  it("nothing on a self-host without texts", () => {
    instance.hosted = false;
    renderWithQuery(RegisterPage, {});

    expect(termsBox()).toBeNull();
    expect(link(m.common_terms())).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: m.auth_register_certify_age() }),
    ).toBeTruthy();
  });

  it("the operator's texts on a self-host that points at them", () => {
    instance.hosted = false;
    appConfig.termsUrl = "https://example.org/terms";
    renderWithQuery(RegisterPage, {});

    expect(termsBox()).toBeTruthy();
    expect(link(m.common_terms())?.getAttribute("href")).toBe(
      "https://example.org/terms",
    );
    expect(link(m.common_privacy())).toBeNull();
  });
});
