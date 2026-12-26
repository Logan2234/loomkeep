import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";
import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecoveryCodesModal from "./RecoveryCodesModal.svelte";
const { downloadBlob } = vi.hoisted(() => ({ downloadBlob: vi.fn() }));
vi.mock("#lib/ui/download.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/ui/download.js")>()),
  downloadBlob,
}));
describe("recovery code export", () => {
  it("downloads grouped codes as a text file for the current account", async () => {
    render(RecoveryCodesModal, {
      codes: ["abcdefghij"],
      accountEmail: "alice@example.test",
      onclose: vi.fn(),
    });
    await userEvent.click(
      screen.getByRole("button", { name: m.settings_mfa_recovery_download() }),
    );
    expect(downloadBlob).toHaveBeenCalledOnce();
    const [body, mime, filename] = downloadBlob.mock.calls[0];
    expect(body).toContain("alice@example.test");
    expect(body).toContain("abcde-fghij");
    expect(mime).toBe("text/plain;charset=utf-8");
    expect(filename).toMatch(/^loomkeep-recovery-codes.*\.txt$/);
  });
});

it("clears copied feedback when a new set of codes is revealed", async () => {
  const copy = vi
    .spyOn(CopyFeedback.prototype, "copy")
    .mockImplementation(async function (this: CopyFeedback) {
      this.value = true;
      return true;
    });
  const props = {
    codes: ["abcdefghij"],
    accountEmail: "alice@example.test",
    onclose: vi.fn(),
  };
  const { rerender } = render(RecoveryCodesModal, props);

  try {
    await userEvent.click(
      screen.getByRole("button", { name: m.settings_mfa_recovery_copy_all() }),
    );
    expect(
      screen.getByRole("button", { name: m.common_copied() }),
    ).toBeTruthy();
    await rerender({ ...props, codes: ["0123456789"] });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: m.common_copied() }),
      ).toBeNull(),
    );
  } finally {
    copy.mockRestore();
  }
});

describe("in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  const show = () => {
    const onclose = vi.fn();
    render(RecoveryCodesModal, {
      codes: ["abcdefghij"],
      accountEmail: "alice@example.test",
      onclose,
    });
    return onclose;
  };

  const close = () =>
    userEvent.click(
      screen.getAllByRole("button", { name: m.common_close() })[0],
    );

  it("asks before closing on codes nobody kept, and brings them back", async () => {
    const onclose = show();
    await close();
    expect(onclose).not.toHaveBeenCalled();
    await userEvent.click(
      await screen.findByRole("button", {
        name: m.settings_mfa_recovery_unsaved_back(),
      }),
    );
    expect(await screen.findByText("abcde-fghij")).toBeTruthy();

    await close();
    await userEvent.click(
      await screen.findByRole("button", {
        name: m.settings_mfa_recovery_unsaved_close(),
      }),
    );
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("closes at once when they were downloaded, or noted", async () => {
    const onclose = show();
    await userEvent.click(
      screen.getByRole("button", {
        name: m.settings_mfa_recovery_download_short(),
      }),
    );
    await close();
    expect(onclose).toHaveBeenCalledOnce();
    await userEvent.click(
      screen.getByRole("button", {
        name: m.settings_mfa_recovery_acknowledge(),
      }),
    );
    expect(onclose).toHaveBeenCalledTimes(2);
  });
});
