import type { ConfigService } from "@nestjs/config";
import { InstanceContactController } from "./instance-contact.controller";

function contactWith(env: Record<string, string>) {
  const config = { get: (key: string) => env[key] } as unknown as ConfigService;
  return new InstanceContactController(config).get();
}

describe("InstanceContactController", () => {
  it("gives members the operator's address", () => {
    expect(
      contactWith({ MAIL_SUPPORT_ADDRESS: "help@media.example.org" }),
    ).toEqual({ email: "help@media.example.org" });
  });

  it("answers an empty address while none is set", () => {
    expect(contactWith({})).toEqual({ email: "" });
  });
});
