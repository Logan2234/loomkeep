import * as Sentry from "@sentry/node";
import { vi } from "vitest";
import type { MailDeliveryFailure, MailService } from "../mail/mail.service";
import type { AdminAlertService } from "../notifications/admin-alert.service";
import { MailAlertService } from "./mail-alert.service";

vi.mock("@sentry/node", () => ({ captureMessage: vi.fn() }));

function make() {
  let listener!: (failure: MailDeliveryFailure) => void;
  const mail = {
    onDeliveryFailed: vi.fn((l: typeof listener) => {
      listener = l;
    }),
  };
  const adminAlerts = { notify: vi.fn().mockResolvedValue(1) };
  const service = new MailAlertService(
    mail as unknown as MailService,
    adminAlerts as unknown as AdminAlertService,
  );
  service.onModuleInit();
  return { fail: (f: MailDeliveryFailure) => listener(f), adminAlerts };
}

describe("MailAlertService", () => {
  beforeEach(() => vi.mocked(Sentry.captureMessage).mockClear());
  afterEach(() => vi.useRealTimers());

  it("pushes one alert to the admins, and reports to GlitchTip", async () => {
    const { fail, adminAlerts } = make();

    fail({ code: "EAUTH", responseCode: 535 });

    await vi.waitFor(() => expect(adminAlerts.notify).toHaveBeenCalled());
    expect(adminAlerts.notify).toHaveBeenCalledWith(
      "ADMIN_MAIL_FAILED",
      expect.objectContaining({ push: expect.any(Function) }),
    );
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      "Email delivery failing (EAUTH 535)",
      expect.objectContaining({ level: "error" }),
    );
  });

  it("alerts at most once an hour while the server keeps failing", async () => {
    vi.useFakeTimers();
    const { fail, adminAlerts } = make();

    fail({ code: "ECONNECTION" });
    fail({ code: "ECONNECTION" });
    vi.advanceTimersByTime(59 * 60 * 1000);
    fail({ code: "ECONNECTION" });
    expect(adminAlerts.notify).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60 * 1000);
    fail({ code: "ECONNECTION" });
    expect(adminAlerts.notify).toHaveBeenCalledTimes(2);
  });
});
