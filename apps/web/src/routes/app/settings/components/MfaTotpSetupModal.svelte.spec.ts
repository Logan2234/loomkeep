import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MfaTotpSetupModal from "./MfaTotpSetupModal.svelte";
describe("TOTP setup modal", () => {
  it("removes spaces and limits the code before enabling confirmation", async () => {
    const onconfirm = vi.fn();
    render(MfaTotpSetupModal, {
      step: "confirm",
      otpauthUri: "",
      secret: "",
      busy: false,
      invalid: false,
      onconfirm,
      onclose: vi.fn(),
    });
    const dialog = screen.getByRole("dialog"),
      input = within(dialog).getByLabelText(
        m.common_code(),
      ) as HTMLInputElement;
    const button = within(dialog).getByRole("button", {
      name: m.common_enable(),
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await userEvent.type(input, "123 4567");
    expect(input.value).toBe("123456");
    expect(button.disabled).toBe(false);
    await userEvent.click(button);
    expect(onconfirm).toHaveBeenCalledOnce();
  });

  it("shows the code, the key in clear and the boxes at once in the V2", async () => {
    applyUiVersion(true);
    const onconfirm = vi.fn();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    render(MfaTotpSetupModal, {
      otpauthUri: "otpauth://totp/example",
      secret: "JBSWY3DPEHPK",
      busy: false,
      invalid: false,
      onconfirm,
      onclose: vi.fn(),
    });

    expect(screen.getByText("JBSW Y3DP EHPK")).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: m.common_copy() }),
    );
    expect(writeText).toHaveBeenCalledWith("JBSWY3DPEHPK");

    await userEvent.click(screen.getAllByRole("textbox")[0]);
    await userEvent.keyboard("123456");
    expect(onconfirm).toHaveBeenCalledOnce();
    applyUiVersion(false);
  });
});
