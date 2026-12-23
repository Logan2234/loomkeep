import { describe, expect, it } from "vitest";
import { hasMfa, recoveryCodesLow } from "./mfa-status";

const none = {
  totpEnabled: false,
  emailEnabled: false,
  webauthnCredentials: [],
  recoveryCodesRemaining: 0,
};

describe("hasMfa", () => {
  it("counts any of the three factors, a security key alone included", () => {
    expect(hasMfa(undefined)).toBe(false);
    expect(hasMfa(none)).toBe(false);
    expect(hasMfa({ ...none, totpEnabled: true })).toBe(true);
    expect(hasMfa({ ...none, emailEnabled: true })).toBe(true);
    expect(
      hasMfa({
        ...none,
        webauthnCredentials: [
          {
            id: "k",
            name: "Key",
            deviceType: "singleDevice",
            createdAt: "",
            lastUsedAt: null,
          },
        ],
      }),
    ).toBe(true);
  });
});

describe("recoveryCodesLow", () => {
  it("warns at two codes or fewer, only once a factor is on", () => {
    const on = { ...none, totpEnabled: true };

    expect(recoveryCodesLow(none)).toBe(false);
    expect(recoveryCodesLow({ ...on, recoveryCodesRemaining: 2 })).toBe(true);
    expect(recoveryCodesLow({ ...on, recoveryCodesRemaining: 3 })).toBe(false);
  });
});
