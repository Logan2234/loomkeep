import { auth } from "#lib/auth/auth.svelte.js";
import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { goto } from "#lib/test/navigation.svelte.js";
import { Domain } from "@loomkeep/shared/enums";
import { render } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DomainGate from "./DomainGate.svelte";

vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const children = createRawSnippet(() => ({ render: () => "<p>page</p>" }));

beforeEach(() => {
  goto.mockClear();
  bootstrap.ready = true;
  appConfig.domains = Object.values(Domain);
  auth.user = { enabledDomains: [Domain.MEDIA] } as never;
});

afterEach(() => {
  bootstrap.ready = false;
  auth.user = null;
});

it("sends a domain turned off back to the home page", async () => {
  render(DomainGate, { domain: Domain.BOOKS, children });
  await tick();
  expect(goto).toHaveBeenCalledWith("/app");
});

it("leaves an enabled domain alone", async () => {
  render(DomainGate, { domain: Domain.MEDIA, children });
  await tick();
  expect(goto).not.toHaveBeenCalled();
});

it("waits to know the user's domains before sending anyone away", async () => {
  bootstrap.ready = false;
  render(DomainGate, { domain: Domain.BOOKS, children });
  await tick();
  expect(goto).not.toHaveBeenCalled();
});
