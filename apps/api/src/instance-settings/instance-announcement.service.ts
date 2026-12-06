import { ErrorCode, Locale } from "@loomkeep/shared/catalog";
import { ANNOUNCEMENT_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { isSafeAnnouncementHref } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import type {
  PublicAnnouncementResponseDto,
  UpdateAnnouncementRequestDto,
} from "./dto/announcement.dto";
import { toAnnouncementDto } from "./instance-announcement.mapper";

const date = (value: string | null) => (value ? new Date(value) : null);

@Injectable()
export class InstanceAnnouncementService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<PublicAnnouncementResponseDto> {
    const row = await this.prisma.instanceAnnouncement.findUnique({
      where: { id: 1 },
    });
    return { announcement: row ? toAnnouncementDto(row) : null };
  }

  async set(
    request: UpdateAnnouncementRequestDto,
  ): Promise<PublicAnnouncementResponseDto> {
    const texts = this.validated(request);
    const maintenance = request.template === "maintenance_scheduled";
    const data = {
      template: request.template,
      severity: request.severity,
      placement: request.placement,
      dismissible: request.dismissible,
      startsAt: date(request.startsAt),
      endsAt: date(request.endsAt),
      maintenanceStart: maintenance ? date(request.maintenanceStart) : null,
      maintenanceEnd: maintenance ? date(request.maintenanceEnd) : null,
      texts: request.template === "custom" ? texts : {},
      href: request.href,
    };
    const row = await this.prisma.instanceAnnouncement.upsert({
      where: { id: 1 },
      create: data,
      update: data,
    });
    return { announcement: toAnnouncementDto(row) };
  }

  async clear(): Promise<void> {
    await this.prisma.instanceAnnouncement.deleteMany();
  }

  /** The custom texts it keeps: the known languages, trimmed, non-empty. */
  private validated(request: UpdateAnnouncementRequestDto) {
    const invalid = () =>
      new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AdminAnnouncementInvalid,
      );

    const texts: Record<string, string> = {};

    for (const [language, text] of Object.entries(request.texts)) {
      if (
        !(Locale as readonly string[]).includes(language) ||
        typeof text !== "string" ||
        text.length > ANNOUNCEMENT_MAX_LENGTH.text
      ) {
        throw invalid();
      }

      if (text.trim()) texts[language] = text.trim();
    }

    if (request.template === "custom" && Object.keys(texts).length === 0) {
      throw invalid();
    }

    if (request.template === "maintenance_scheduled") {
      const { maintenanceStart, maintenanceEnd } = request;

      if (
        !maintenanceStart ||
        !maintenanceEnd ||
        new Date(maintenanceEnd) <= new Date(maintenanceStart)
      ) {
        throw invalid();
      }
    }

    const { startsAt, endsAt, href } = request;

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      throw invalid();
    }

    if (href !== null && !isSafeAnnouncementHref(href)) throw invalid();

    return texts;
  }
}
