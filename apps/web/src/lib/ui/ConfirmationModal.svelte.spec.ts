import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ConfirmationModal from "./ConfirmationModal.svelte";

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

it("pictures the work it is about, and says exactly what the button does", async () => {
  const onConfirm = vi.fn();
  render(ConfirmationModal, {
    props: {
      title: "Remove Dune?",
      message: "Nothing is lost.",
      confirmLabel: "Remove",
      danger: true,
      work: { title: "Dune", imageUrl: "https://img.example/dune.jpg" },
      onConfirm,
      onCancel: vi.fn(),
    },
  });

  expect(
    screen
      .getByRole("dialog", { name: "Remove Dune?" })
      .querySelector("img")
      ?.getAttribute("src"),
  ).toBe("https://img.example/dune.jpg");
  await userEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(onConfirm).toHaveBeenCalledOnce();
});
