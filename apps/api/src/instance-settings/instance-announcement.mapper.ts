import type { InstanceAnnouncement } from "@prisma/client";
import type { AnnouncementResponseDto } from "./dto/announcement.dto";

export function toAnnouncementDto(
  row: InstanceAnnouncement,
): AnnouncementResponseDto {
  return {
    template: row.template as AnnouncementResponseDto["template"],
    severity: row.severity as AnnouncementResponseDto["severity"],
    placement: row.placement as AnnouncementResponseDto["placement"],
    dismissible: row.dismissible,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    maintenanceStart: row.maintenanceStart?.toISOString() ?? null,
    maintenanceEnd: row.maintenanceEnd?.toISOString() ?? null,
    texts: row.texts as Record<string, string>,
    href: row.href,
    updatedAt: row.updatedAt.toISOString(),
  };
}
