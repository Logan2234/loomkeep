import type {
  ReportCategory,
  ReportMotif,
  ReportProfilePart,
  ReportStatus,
  ReportTargetType,
} from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";
import {
  ReportTargetOwnerResponseDto,
  ReportTargetSummaryResponseDto,
} from "./report-target-summary-response.dto";

export class ReportResponseDto {
  id!: string;
  targetType!: ReportTargetType;
  targetId!: string;

  /** Null on reports filed before the category/motif picker existed. */
  category!: ReportCategory | null;

  /** Null for the OTHER category (and on pre-picker reports). */
  motif!: ReportMotif | null;

  /** USER reports only: the part of the profile the report is about. */
  profilePart!: ReportProfilePart | null;
  reason!: string | null;
  status!: ReportStatus;
  createdAt!: string;
  resolvedAt!: string | null;

  /** Null once the reporter's account has been deleted — the moderation record stays. */
  reporter!: UserSummaryResponseDto | null;

  /**
   * Who the reported content belongs to, known even once it's deleted, with
   * every report ever filed on their content (this one included, deleted
   * content too). Null when unknown or the account was deleted.
   */
  targetOwner!: ReportTargetOwnerResponseDto | null;

  /** Null if the underlying target was since deleted. */
  target!: ReportTargetSummaryResponseDto | null;
}
