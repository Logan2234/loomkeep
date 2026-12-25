import { m } from "#lib/paraglide/messages.js";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ScanIsbnModal from "./ScanIsbnModal.svelte";

describe("ScanIsbnModal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns the camera off when closed before the permission prompt was answered", async () => {
    let grant!: (stream: MediaStream) => void;
    const stopTrack = vi.fn();
    vi.stubGlobal("navigator", {
      ...navigator,
      mediaDevices: {
        getUserMedia: () =>
          new Promise<MediaStream>((resolve) => (grant = resolve)),
      },
    });

    const { unmount } = render(ScanIsbnModal, {
      onclose: vi.fn(),
      ondetect: vi.fn(),
    });
    unmount();
    grant({ getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream);

    await vi.waitFor(() => expect(stopTrack).toHaveBeenCalled());
  });

  it("reports no code read by a frame still decoding when it was closed", async () => {
    let decoded!: (codes: { rawValue: string }[]) => void;
    const detect = vi.fn(
      () =>
        new Promise<{ rawValue: string }[]>((resolve) => (decoded = resolve)),
    );
    vi.stubGlobal(
      "BarcodeDetector",
      class {
        detect = detect;
      },
    );
    vi.stubGlobal("navigator", {
      ...navigator,
      mediaDevices: {
        getUserMedia: () =>
          Promise.resolve(
            Object.assign(new MediaStream(), { getTracks: () => [] }),
          ),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const ondetect = vi.fn();

    const { unmount } = render(ScanIsbnModal, {
      onclose: vi.fn(),
      ondetect,
      accept: () => true,
    });
    await vi.waitFor(() => expect(detect).toHaveBeenCalled());
    unmount();
    decoded([{ rawValue: "0724384960650" }]);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(ondetect).not.toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", m.common_camera_denied()],
    ["NotReadableError", m.common_camera_unavailable()],
  ])("tells a refused camera from a broken one (%s)", async (name, message) => {
    vi.stubGlobal("navigator", {
      ...navigator,
      mediaDevices: {
        getUserMedia: () => Promise.reject(new DOMException("", name)),
      },
    });

    render(ScanIsbnModal, { onclose: vi.fn(), ondetect: vi.fn() });

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it("offers to type the ISBN where a page can take it", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      mediaDevices: { getUserMedia: () => new Promise(() => {}) },
    });
    const onmanual = vi.fn();
    const props = { onclose: vi.fn(), ondetect: vi.fn() };

    const { rerender } = render(ScanIsbnModal, props);
    const name = m.scan_isbn_manual();
    expect(screen.queryByRole("button", { name })).toBeNull();

    await rerender({ ...props, onmanual });
    await fireEvent.click(screen.getByRole("button", { name }));
    expect(onmanual).toHaveBeenCalled();
  });
});
