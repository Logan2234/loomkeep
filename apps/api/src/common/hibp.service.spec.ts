import { vi } from "vitest";
import { HibpService } from "./hibp.service";

// Node defines global fetch lazily, which confuses vi.spyOn on restore;
// plain assignment + manual restore is more reliable.
const originalFetch = global.fetch;

// What the range API lists after the 5-char prefix of each input's SHA-1:
// "password123" for the first, "a-safe-password" for the second.
const PWNED_SUFFIX = "C6008F9CAB4083784CBD1874F76618D2A97";
const PADDED_SUFFIX = "719E4F78500F3FDF1582E9CF531D970754C";

function mockRangeResponse(body: string, status = 200): void {
  global.fetch = vi.fn(() =>
    Promise.resolve(new Response(body, { status })),
  ) as typeof fetch;
}

describe("HibpService", () => {
  let service: HibpService;

  beforeEach(() => {
    service = new HibpService();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns true when the suffix is present with a positive count", async () => {
    mockRangeResponse(
      `${PWNED_SUFFIX}:5\nAAAA0000000000000000000000000000000:0`,
    );

    await expect(service.isPasswordPwned("password123")).resolves.toBe(true);
  });

  it("returns false when the suffix is absent", async () => {
    mockRangeResponse("AAAA0000000000000000000000000000000:0");

    await expect(service.isPasswordPwned("a-safe-password")).resolves.toBe(
      false,
    );
  });

  it("returns false for a padding entry (count 0)", async () => {
    mockRangeResponse(`${PADDED_SUFFIX}:0`);

    await expect(service.isPasswordPwned("a-safe-password")).resolves.toBe(
      false,
    );
  });

  it("fails open (false) when the HIBP API returns an error status", async () => {
    mockRangeResponse("", 503);

    await expect(service.isPasswordPwned("anything")).resolves.toBe(false);
  });

  it("fails open (false) when the fetch rejects", async () => {
    global.fetch = vi.fn(() =>
      Promise.reject(new Error("network down")),
    ) as typeof fetch;

    await expect(service.isPasswordPwned("anything")).resolves.toBe(false);
  });
});
