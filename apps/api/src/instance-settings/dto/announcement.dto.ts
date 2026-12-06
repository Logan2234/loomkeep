import type {
  AnnouncementPlacement,
  AnnouncementSeverity,
  AnnouncementTemplate,
} from "@loomkeep/shared/contracts";
import {
  ANNOUNCEMENT_MAX_LENGTH,
  ANNOUNCEMENT_PLACEMENTS,
  ANNOUNCEMENT_SEVERITIES,
  ANNOUNCEMENT_TEMPLATES,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsObject,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";

export class UpdateAnnouncementRequestDto {
  @ApiProperty({ enum: ANNOUNCEMENT_TEMPLATES })
  @IsIn(ANNOUNCEMENT_TEMPLATES)
  template!: AnnouncementTemplate;

  @ApiProperty({ enum: ANNOUNCEMENT_SEVERITIES })
  @IsIn(ANNOUNCEMENT_SEVERITIES)
  severity!: AnnouncementSeverity;

  @ApiProperty({ enum: ANNOUNCEMENT_PLACEMENTS })
  @IsIn(ANNOUNCEMENT_PLACEMENTS)
  placement!: AnnouncementPlacement;

  /** Whether a visitor can close it. */
  @IsBoolean()
  dismissible!: boolean;

  /** ISO datetime the strip starts to show, or null for as soon as saved. */
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  startsAt!: string | null;

  /** ISO datetime the strip stops showing, or null to stay until removed. */
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  endsAt!: string | null;

  /** The maintenance template's start; required with it. */
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  maintenanceStart!: string | null;

  /** The maintenance template's end; required with it. */
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  maintenanceEnd!: string | null;

  /** The custom template's text, keyed by language (fr, en, it). */
  @IsObject()
  texts!: Record<string, string>;

  /** A site path (/app/…) or an http(s) URL for a "Learn more" button. */
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(ANNOUNCEMENT_MAX_LENGTH.href)
  href!: string | null;
}

export class AnnouncementResponseDto {
  @ApiProperty({ enum: ANNOUNCEMENT_TEMPLATES })
  template!: AnnouncementTemplate;

  @ApiProperty({ enum: ANNOUNCEMENT_SEVERITIES })
  severity!: AnnouncementSeverity;

  @ApiProperty({ enum: ANNOUNCEMENT_PLACEMENTS })
  placement!: AnnouncementPlacement;

  dismissible!: boolean;
  startsAt!: string | null;
  endsAt!: string | null;
  maintenanceStart!: string | null;
  maintenanceEnd!: string | null;
  texts!: Record<string, string>;
  href!: string | null;

  /** Closing the strip is remembered per version: an edit brings it back. */
  updatedAt!: string;
}

export class PublicAnnouncementResponseDto {
  /** Null when there is none. Display dates are the reader's clock to check. */
  announcement!: AnnouncementResponseDto | null;
}
