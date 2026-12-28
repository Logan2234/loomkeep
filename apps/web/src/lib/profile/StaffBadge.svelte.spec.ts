import { m } from "#lib/paraglide/messages.js";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import StaffBadge from "./StaffBadge.svelte";

const instance = vi.hoisted(() => ({ hosted: false }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

describe("StaffBadge", () => {
  it("names an administrator on a self-hosted instance", () => {
    instance.hosted = false;
    render(StaffBadge);

    expect(screen.getByTitle(m.staff_badge_admin_hint()).textContent).toContain(
      m.common_admin(),
    );
  });

  it("names the developer on loomkeep.app", () => {
    instance.hosted = true;
    render(StaffBadge);

    expect(screen.getByTitle(m.staff_badge_dev_hint()).textContent).toContain(
      m.staff_badge_dev(),
    );
  });
});
