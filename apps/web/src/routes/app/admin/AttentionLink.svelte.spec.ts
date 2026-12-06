import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import AttentionLink from "./AttentionLink.svelte";

const props = {
  icon: "heart",
  title: "Survey",
  detail: "One minute",
  tone: "warning",
} as const;

it("is a link when it has a destination", () => {
  render(AttentionLink, { ...props, href: "/app/admin/services" });

  expect(
    screen.getByRole("link", { name: /Survey/ }).getAttribute("href"),
  ).toBe("/app/admin/services");
});

it("is a button when it opens something in place", async () => {
  const onclick = vi.fn();
  render(AttentionLink, { ...props, onclick });

  await userEvent.setup().click(screen.getByRole("button", { name: /Survey/ }));

  expect(onclick).toHaveBeenCalledOnce();
});
