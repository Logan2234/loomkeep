import type { ServiceStatusItemDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import type { ServiceArea } from "@loomkeep/shared/contracts";
import { afterEach, describe, expect, it } from "vitest";
import {
  adminJobButtonState,
  adminJobLabel,
  adminJobSchedule,
  adminServiceDetail,
  adminServiceLabel,
  adminTemplateFieldLabel,
  adminTemplateLabel,
  groupAdminEmailTemplates,
  groupAdminServices,
} from "./admin-presentation";

const previousLocale = getLocale;
afterEach(() => overwriteGetLocale(previousLocale));
const service = (area: ServiceArea): ServiceStatusItemDto => ({
  key: "omdb",
  area,
  label: "OMDb (ratings)",
  required: false,
  configured: true,
  reachable: true,
});

describe("admin presentation", () => {
  it.each(["fr", "en", "it"] as const)(
    "localizes and groups the complete email gallery in %s",
    (locale) => {
      overwriteGetLocale(() => locale);
      const keys = [
        "welcome",
        "invitation",
        "verifyEmail",
        "emailChangeCode",
        "inactivityWarning",
        "accountDeleted",
        "passwordResetLink",
        "passwordChanged",
        "emailChangedOld",
        "emailChangedNew",
        "mfaEmailCode",
        "newDeviceLogin",
        "securityAlert",
        "apiKeyCreated",
        "apiKeyExpiring",
        "apiKeyLeaked",
        "newsletter",
        "episodeDigest",
        "sagaSequel",
        "moderationDecision",
        "adminNewUser",
        "quotaAlert",
        "jobAlert",
        "reportsDigest",
      ];
      const groups = groupAdminEmailTemplates(keys.map((key) => ({ key })));
      expect(
        groups.flatMap((group) => group.items.map(({ key }) => key)),
      ).toEqual(keys);
      expect(groups.map(({ label }) => label)).toEqual([
        m.common_account(),
        m.common_security(),
        m.admin_template_group_updates(),
        m.admin_template_group_moderation(),
        m.admin_template_group_admin(),
      ]);
      for (const key of keys) expect(adminTemplateLabel(key)).not.toBe(key);

      for (const key of [
        "inviter",
        "event",
        "reason",
        "foundAt",
        "occurredAt",
        "decisionId",
        "decidedAt",
        "name",
        "expiresAt",
      ]) {
        expect(adminTemplateFieldLabel(key)).not.toBe(key);
      }

      expect(groupAdminEmailTemplates([{ key: "futureTemplate" }])).toEqual([
        {
          label: m.admin_template_group_other(),
          items: [{ key: "futureTemplate" }],
        },
      ]);
      expect(groupAdminEmailTemplates([])).toEqual([]);
    },
  );
  it("disables only the job currently being launched", () => {
    expect(adminJobButtonState(null, "backup.run")).toEqual({
      disabled: false,
      running: false,
    });
    expect(adminJobButtonState("backup.run", "backup.run")).toEqual({
      disabled: true,
      running: true,
    });
    expect(adminJobButtonState("backup.run", "reports.digest")).toEqual({
      disabled: false,
      running: false,
    });
  });

  it.each(["fr", "en"] as const)(
    "keeps all API services visible in %s",
    (locale) => {
      overwriteGetLocale(() => locale);
      const services = (
        [
          "MEDIA",
          "GAMES",
          "BOOKS",
          "MUSIC",
          "PODCASTS",
          "BOARDGAMES",
          "SYSTEM",
        ] as const
      ).map(service);
      const groups = groupAdminServices(services);
      expect(groups.flatMap((group) => group.items)).toEqual(services);
      expect(groups.map((group) => group.label)).toEqual([
        m.common_Media(),
        m.common_Games(),
        m.common_Books(),
        m.common_Music(),
        m.common_Podcasts(),
        m.common_Boardgames(),
        m.common_system(),
      ]);
      expect(adminServiceLabel("omdb", "OMDb (ratings)")).toBe(
        locale === "fr" ? "OMDb (notes)" : "OMDb (ratings)",
      );
      expect(adminServiceLabel("", "OMDb (ratings)")).toBe(
        m.admin_service_omdb(),
      );
      expect(adminServiceLabel("license", "EE license")).toBe(
        locale === "fr" ? "Licence EE" : "EE license",
      );
      expect(adminServiceLabel("tmdb", "TMDB")).toBe("TMDB");
      expect(adminServiceDetail({ ...services[0], configured: false })).toBe(
        m.admin_service_missing_key(),
      );
      expect(adminServiceDetail({ ...services[0], reachable: false })).toBe(
        m.admin_service_unreachable(),
      );
      expect(
        adminServiceDetail({
          ...services[0],
          comingSoon: true,
          configured: false,
        }),
      ).toBeNull();
      expect(adminServiceDetail(services[0])).toBeNull();
    },
  );

  it.each(["fr", "en"] as const)(
    "localizes every registered job and admin gallery control in %s",
    (locale) => {
      overwriteGetLocale(() => locale);

      for (const key of [
        "notifications.scan",
        "notifications.digest",
        "media.refreshStale",
        "games.refreshStale",
        "books.refreshStale",
        "music.refreshStale",
        "reports.digest",
        "backup.run",
        "users.inactiveAccountsScan",
      ]) {
        expect(adminJobLabel(key)).not.toBe(key);
        expect(adminJobSchedule(key)).not.toBeNull();
      }

      expect(adminJobSchedule("media.refreshStale")).toBe(
        locale === "fr" ? "Toutes les 6 heures" : "Every 6 hours",
      );
      expect(adminJobSchedule("backup.run")).toBe(
        m.admin_job_daily_at({ time: "03:00" }),
      );

      for (const key of [
        "welcome",
        "verifyEmail",
        "passwordResetLink",
        "passwordChanged",
        "emailChangedOld",
        "emailChangedNew",
        "emailChangeCode",
        "mfaEmailCode",
        "newsletter",
        "episodeDigest",
        "reportsDigest",
        "quotaAlert",
        "newDeviceLogin",
        "inactivityWarning",
        "moderationDecision",
      ]) {
        expect(adminTemplateLabel(key)).not.toBe(key);
      }

      for (const key of [
        "displayName",
        "token",
        "newEmail",
        "oldEmail",
        "code",
        "title",
        "content",
        "itemCount",
        "period",
        "pendingCount",
        "deviceLabel",
        "ip",
        "deletionDate",
        "measure",
        "legalBasis",
        "reasonText",
        "tosClause",
        "provider",
        "count",
        "limit",
      ]) {
        expect(adminTemplateFieldLabel(key)).not.toBe(key);
      }

      expect(adminTemplateFieldLabel("deviceLabel")).toBe(
        locale === "fr" ? "Appareil" : "Device",
      );
      expect(adminJobLabel("future.job")).toBe("future.job");
      expect(adminJobSchedule("future.job")).toBeNull();
      expect(adminTemplateLabel("futureTemplate")).toBe("futureTemplate");
    },
  );
});
