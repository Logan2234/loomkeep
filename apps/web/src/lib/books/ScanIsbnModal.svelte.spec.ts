import { render } from "@testing-library/svelte";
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
});
