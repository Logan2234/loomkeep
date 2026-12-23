import { Controller, Get } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOkResponse } from "@nestjs/swagger";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Public } from "../auth/decorators/public.decorator";
import { isRegistrationOpenFor } from "../auth/registration.config";
import { isHardened } from "../common/hardening.util";
import { configuredSupportAddress } from "../common/instance-defaults";
import { primaryWebOrigin } from "../common/web-origin.util";
import { isChatEnabled } from "../instance-settings/chat.config";
import { isGamificationEnabled } from "../instance-settings/gamification.config";
import { instanceDomains } from "../instance-settings/instance-domains";
import {
  asksAcquisitionSource,
  instanceSetting,
  isHostedConfig,
  selfHostSetting,
} from "../instance-settings/instance-settings.store";
import { isSocialEnabled } from "../instance-settings/social.config";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { PublicConfigResponseDto } from "./dto/public-config-response.dto";

// which optional surfaces (e.g. social) to render.
@Public()
@Controller("config")
export class PublicConfigController {
  constructor(
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOkResponse({ type: PublicConfigResponseDto })
  async get(): Promise<PublicConfigResponseDto> {
    const raw = await readFile(join(__dirname, "../../package.json"), "utf-8");
    const { version } = JSON.parse(raw) as { version: string };
    const hosted = isHostedConfig(this.config);

    return {
      socialEnabled: isSocialEnabled(this.config),
      chatEnabled: isChatEnabled(this.config),
      gamificationEnabled: isGamificationEnabled(this.config),
      contactFormEnabled: this.mail.canReceiveContact(),
      registrationEnabled: await isRegistrationOpenFor(
        this.prisma,
        this.config,
      ),
      publicApiEnabled: instanceSetting(this.config, "publicApiEnabled"),
      // Its answers feed loomkeep.app's statistics.
      askAcquisitionSource: asksAcquisitionSource(this.config),
      domains: instanceDomains(this.config),
      adminMfaEnforced: isHardened((key) => this.config.get<string>(key)),
      version,
      // Set at build time (see apps/api/Dockerfile) — "unknown" outside a
      // CI-built image (pnpm dev, or any docker compose run against a
      // locally-tagged image rather than one pulled from GHCR).
      gitSha: (process.env.GIT_SHA ?? "unknown").slice(0, 7),
      supportEmail: hosted
        ? (configuredSupportAddress(
            instanceSetting(this.config, "supportEmail"),
            primaryWebOrigin(this.config.get<string>("WEB_ORIGIN")),
          ) ?? "")
        : "",
      mailConfigured: this.mail.isConfigured(),
      termsUrl: selfHostSetting(this.config, "termsUrl"),
      privacyUrl: selfHostSetting(this.config, "privacyUrl"),
      instanceName: selfHostSetting(this.config, "instanceName"),
      welcomeMessage: selfHostSetting(this.config, "welcomeMessage"),
      redirectVisitorsEnabled: selfHostSetting(
        this.config,
        "redirectVisitorsEnabled",
      ),
    };
  }
}
