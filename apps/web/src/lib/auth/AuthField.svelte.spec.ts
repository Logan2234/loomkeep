import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it } from "vitest";
import AuthField from "./AuthField.svelte";

const children = createRawSnippet((id: () => string) => ({
  render: () => `<div><input id="${id()}" /><button>Show</button></div>`,
}));

describe("AuthField", () => {
  it("names its input, and nothing else beside it", () => {
    render(AuthField, { label: "Password", children });

    expect(screen.getByLabelText("Password").tagName).toBe("INPUT");
  });
});
