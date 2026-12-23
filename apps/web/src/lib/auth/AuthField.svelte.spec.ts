import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it } from "vitest";
import AuthField from "./AuthField.svelte";

const children = createRawSnippet((field: () => { id: string }) => ({
  render: () => `<div><input id="${field().id}" /><button>Show</button></div>`,
}));

describe("AuthField", () => {
  it("names its input, and nothing else beside it", () => {
    render(AuthField, { label: "Password", children });

    expect(screen.getByLabelText("Password").tagName).toBe("INPUT");
  });

  it("shows what was refused in it, and ties it to the input", () => {
    render(AuthField, {
      label: "Email",
      error: "Already taken",
      children: createRawSnippet(
        (field: () => { id: string; "aria-describedby"?: string }) => ({
          render: () =>
            `<input id="${field().id}" aria-describedby="${field()["aria-describedby"]}" />`,
        }),
      ),
    });

    expect(
      screen.getByRole("textbox", { description: "Already taken" }),
    ).toBeTruthy();
  });
});
