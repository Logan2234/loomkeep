import { afterEach, describe, expect, it, vi } from "vitest";
import { shareLink } from "./share";

const link = { title: "Dune", url: "https://loomkeep.app/app/books/1" };

describe("shareLink", () => {
  afterEach(() => vi.unstubAllGlobals());

  const failWith = (name: string) =>
    vi.stubGlobal("navigator", {
      share: () => Promise.reject(new DOMException("", name)),
    });

  it("takes closing the sheet for an answer, not a failure", async () => {
    failWith("AbortError");
    await expect(shareLink(link)).resolves.toBeUndefined();
  });

  it("lets a real failure through", async () => {
    failWith("NotAllowedError");
    await expect(shareLink(link)).rejects.toThrow();
  });
});
