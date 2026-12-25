import { type ListItemTargetType } from "@loomkeep/shared/contracts";
import type { List, ListItem } from "@prisma/client";
import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import type { ReviewTargetSummaryResponseDto } from "../reviews/dto/review-target-summary-response.dto";
import type { ListItemResponseDto } from "./dto/list-item-response.dto";
import type { ListResponseDto } from "./dto/list-response.dto";

export function toListDto(
  row: List,
  author: UserSummaryResponseDto,
): ListResponseDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    visibility: row.visibility,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    author,
  };
}

export function toListItemDto(
  row: ListItem,
  targets: Map<string, ReviewTargetSummaryResponseDto>,
): ListItemResponseDto {
  return {
    id: row.id,
    targetType: row.targetType as ListItemTargetType,
    targetId: row.targetId,
    position: row.position,
    addedAt: row.addedAt.toISOString(),
    note: row.note,
    target: targets.get(`${row.targetType}:${row.targetId}`) ?? null,
  };
}
