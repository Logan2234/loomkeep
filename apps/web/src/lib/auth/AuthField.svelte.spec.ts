import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it } from "vitest";
import AuthField from "./AuthField.svelte";

const children = createRawSnippet(() => ({
  render: () => `<input class="input" placeholder="Email" />`,
}));

describe("AuthField", () => {
  it("names its input with visible text, not the placeholder alone", () => {
    render(AuthField, { label: "Email", children });

    expect(screen.getByText("Email").tagName).toBe("SPAN");
    expect(screen.getByLabelText("Email").tagName).toBe("INPUT");
  });
});
