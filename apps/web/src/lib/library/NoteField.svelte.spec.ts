import { m } from "#lib/paraglide/messages.js";
import { fieldText, focusField, selectInField } from "#lib/test/field.js";
import { ENTRY_NOTES_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NoteField from "./NoteField.svelte";

async function setup(value: string | null = null) {
  const onChange = vi.fn();
  const view = render(NoteField, { value, onChange });
  const box = await screen.findByRole("textbox", { name: m.notefield_label() });
  await focusField(box);
  return { box, onChange, user: userEvent.setup(), ...view };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("NoteField", () => {
  it("is named after its visible label, not its placeholder", async () => {
    render(NoteField, {
      placeholder: "What did you think?",
      onChange: vi.fn(),
    });

    expect(
      await screen.findByRole("textbox", { name: m.notefield_label() }),
    ).toBeTruthy();
  });

  it("saves the text as written on leaving the field, once", async () => {
    const { box, onChange, user } = await setup();

    await user.type(box, "# Épisode 1", { skipClick: true });
    expect(onChange).not.toHaveBeenCalled();
    box.blur();
    await settle();

    expect(onChange).toHaveBeenCalledExactlyOnceWith("# Épisode 1");
  });

  it("clears the note when emptied", async () => {
    const { box, onChange, user } = await setup("a");

    await user.type(box, "{Backspace}", { skipClick: true });
    box.blur();
    await settle();

    expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps what is being typed when an earlier save comes back", async () => {
    const { box, user, rerender } = await setup("un");

    await user.type(box, " deux", { skipClick: true });
    await rerender({ value: "un d" });

    expect(fieldText(box)).toBe("un deux");
  });

  it("turns the caret's line into a heading from the toolbar", async () => {
    const { box, user } = await setup("Final");
    const button = screen.getByRole("button", {
      name: m.notefield_heading({ level: 2 }),
    });

    await user.click(button);
    await settle();

    expect(fieldText(box)).toBe("## Final");
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("goes on with a list on Enter", async () => {
    const { box, user } = await setup("- un");

    await user.type(box, "{Enter}deux", { skipClick: true });

    expect(fieldText(box)).toBe("- un\n- deux");
  });

  it("offers emoji by their code, and takes the one picked", async () => {
    const { box, user } = await setup("Bien ");

    await user.type(box, ":fire", { skipClick: true });
    await screen.findByRole("listbox", { name: m.chat_emoji() });
    await user.keyboard("{Enter}");

    expect(fieldText(box)).toBe("Bien 🔥 ");
  });

  it("puts the selection in bold with the shortcut", async () => {
    const { box, user } = await setup("très bon");

    selectInField(box, 0, 4);
    await settle();
    await user.keyboard("{Control>}b{/Control}");

    expect(fieldText(box)).toBe("**très** bon");
  });

  it("says a note is too long instead of cutting or losing it", async () => {
    const { box, onChange, user } = await setup(
      "a".repeat(ENTRY_NOTES_MAX_LENGTH),
    );

    await user.type(box, "b", { skipClick: true });
    box.blur();
    await settle();

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
});
