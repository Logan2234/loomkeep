import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import Avatar from "./Avatar.svelte";

describe("Avatar", () => {
  it("loads an uploaded picture lazily and decodes it off the main thread", () => {
    const { container } = render(Avatar, {
      props: { seed: "julie", url: "/users/u1/avatar?v=1" },
    });

    const img = container.querySelector("img")!;
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("decoding")).toBe("async");
    expect(
      screen.getByRole("img", { name: m.avatar_alt({ seed: "julie" }) }),
    ).toBeTruthy();
  });
});
