import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { renderWithQuery } from "#lib/test/render.js";
import { QueryClient, QueryObserver } from "@tanstack/svelte-query";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PageError from "./PageError.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

const props = {
  message: "The catalog is down",
  icon: "tv" as const,
  backHref: "/app/media",
  backLabel: "Video",
};

it("tries again what failed", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const load = vi.fn().mockRejectedValueOnce(new Error("down"));
  load.mockResolvedValue("ok");
  const observer = new QueryObserver(client, {
    queryKey: ["work"],
    queryFn: load,
  });
  const stop = observer.subscribe(() => {});
  await vi.waitFor(() =>
    expect(client.getQueryState(["work"])?.status).toBe("error"),
  );

  renderWithQuery(PageError, props, client);
  expect(screen.getByRole("alert").textContent).toContain(props.message);
  await userEvent.click(screen.getByRole("button", { name: m.common_retry() }));

  expect(load).toHaveBeenCalledTimes(2);
  stop();
});

it("offers the way back alone when there is nothing to try again", () => {
  renderWithQuery(PageError, props);

  expect(screen.queryByRole("button", { name: m.common_retry() })).toBeNull();
  expect(
    screen.getByRole("link", { name: m.common_back() }).getAttribute("href"),
  ).toBe("/app/media");
});
