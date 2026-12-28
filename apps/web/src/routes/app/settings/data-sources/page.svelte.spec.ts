import { DOMAINS } from "#lib/constants/domains.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { Domain } from "@loomkeep/shared/enums";
import { render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import Page from "./+page.svelte";

const ALL = appConfig.domains;

afterEach(() => {
  appConfig.domains = ALL;
});

describe("Data sources", () => {
  it("credits only the sources of the domains the instance offers", () => {
    appConfig.domains = [Domain.BOOKS];
    render(Page);

    expect(
      screen.getByRole("heading", { name: DOMAINS.BOOKS.label }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: DOMAINS.MEDIA.label })).toBe(
      null,
    );
  });
});
