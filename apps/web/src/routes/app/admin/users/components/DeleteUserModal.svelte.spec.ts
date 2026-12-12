import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import DeleteUserModal from "./DeleteUserModal.svelte";

describe("DeleteUserModal", () => {
  it("names the confirmation field after the instruction asking for the username", () => {
    render(DeleteUserModal, {
      props: {
        username: "julie",
        displayName: "Julie",
        busy: false,
        error: null,
        fieldErrors: {},
        onConfirm: vi.fn(),
        onCancel: vi.fn(),
      },
    });

    const field = screen.getByRole("textbox", {
      name: new RegExp(m.admin_users_confirm_type().trim()),
    });
    expect(field.getAttribute("name")).toBe("confirmation");
  });
});
