import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { splitAdminServices } from "./admin-services";

const service = (
  key: string,
  extra: Partial<ServiceStatusItemDto> = {},
): ServiceStatusItemDto =>
  ({ key, configured: false, ...extra }) as ServiceStatusItemDto;

const SERVICES = [
  service("steam"),
  service("quackback", { configured: true }),
  service("podcastindex", { comingSoon: true }),
  service("unleash"),
  service("turnstile", { configured: true }),
];

const keys = (services: ServiceStatusItemDto[]) => services.map((s) => s.key);

describe("splitAdminServices", () => {
  it("lists everything on loomkeep.app", () => {
    const { listed, folded } = splitAdminServices(SERVICES, true);

    expect(keys(listed)).toEqual(keys(SERVICES));
    expect(folded).toEqual([]);
  });

  // A missing catalogue key stays in sight: it is a feature the instance lacks.
  it("folds a self-host's unset extras and drops what it can't use", () => {
    const { listed, folded } = splitAdminServices(SERVICES, false);

    expect(keys(listed)).toEqual(["steam", "turnstile"]);
    expect(keys(folded)).toEqual(["unleash"]);
  });
});
