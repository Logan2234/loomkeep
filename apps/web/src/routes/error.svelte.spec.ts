import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "./+error.svelte";

const state = vi.hoisted(() => ({
  status: 404,
  url: new URL("http://localhost/app/books?sort=title"),
}));
vi.mock("$app/state", () => ({ page: state }));

afterEach(() => {
  state.status = 404;
  delete document.documentElement.dataset.ui;
});

describe("error page", () => {
  it("titles the tab in the words of the interface shown", () => {
    const { unmount } = render(ErrorPage);
    expect(document.title).toContain(m.error_404_title());
    unmount();

    document.documentElement.dataset.ui = "v2";
    render(ErrorPage);
    expect(document.title).toContain(m.error_404_v2_title());
  });

  it("tells a failure from a missing page", () => {
    state.status = 500;
    render(ErrorPage);

    expect(screen.getByText(m.error_generic_v2_title())).toBeTruthy();
    expect(screen.queryByText(m.error_404_v2_title())).toBeNull();
  });

  it("offers to load the same address again after a failure only", () => {
    const { unmount } = render(ErrorPage);
    expect(screen.queryByText(m.common_retry())).toBeNull();
    unmount();

    state.status = 500;
    render(ErrorPage);
    const retry = screen.getByText(m.common_retry());
    expect(retry.getAttribute("href")).toBe("/app/books?sort=title");
  });
});
