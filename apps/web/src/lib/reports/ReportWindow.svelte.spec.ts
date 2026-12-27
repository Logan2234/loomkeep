import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ReportWindow from "./ReportWindow.svelte";

function open(targetType: "USER" | "COMMENT") {
  const onSubmit = vi.fn();
  render(ReportWindow, {
    props: { title: "Report", targetType, onClose: vi.fn(), onSubmit },
  });
  return { onSubmit, user: userEvent.setup() };
}

const button = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

describe("ReportWindow", () => {
  it("files the category that the motif picked in a shared tile belongs to", async () => {
    const { user, onSubmit } = open("COMMENT");

    await user.click(button(m.report_tile_illegal()));
    await user.click(
      screen.getByRole("radio", { name: m.report_motif_minor_content() }),
    );
    await user.click(button(m.common_report()));

    expect(onSubmit).toHaveBeenCalledWith({
      category: "MINOR_ENDANGERMENT",
      motif: "MINOR_ENDANGERMENT_CONTENT",
      reason: undefined,
      profilePart: undefined,
    });
  });

  it("needs nothing more for a spoiler, and lets the tile be changed", async () => {
    const { user, onSubmit } = open("COMMENT");

    await user.click(button(m.report_category_harassment()));
    expect((button(m.common_report()) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await user.click(button(m.report_category_harassment()));
    await user.click(button(m.report_category_spoiler()));
    await user.click(button(m.common_report()));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        category: "SPOILER",
        motif: "SPOILER_UNTAGGED",
      }),
    );
  });

  it("asks for a word of explanation when nothing else fits", async () => {
    const { user, onSubmit } = open("COMMENT");

    await user.click(button(m.common_other()));
    await user.click(button(m.common_report()));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(
      screen.getByRole("textbox", { name: m.report_reason_placeholder() }),
      "Off the rails",
    );
    await user.click(button(m.common_report()));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ category: "OTHER", reason: "Off the rails" }),
    );
  });

  it("asks which part of a profile is wrong first", async () => {
    const { user } = open("USER");
    expect(
      screen.queryByRole("button", {
        name: new RegExp(`^${m.report_tile_illegal()}`),
      }),
    ).toBeNull();

    await user.click(button(m.report_part_photo()));

    expect(button(m.report_tile_illegal())).toBeTruthy();
  });
});
