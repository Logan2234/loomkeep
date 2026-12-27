import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MfaTotpSetupModal from "./MfaTotpSetupModal.svelte";
describe("TOTP setup modal", () => {
  it("shows the code, the key in clear and the boxes at once", async () => {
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
  });
});
