import type { ListKind, ListVisibility } from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** A list's own metadata, without its items (see `ListDetailDto` for those). */
export class ListResponseDto {
  id!: string;
  title!: string;
  description!: string | null;
  kind!: ListKind;
  visibility!: ListVisibility;
  createdAt!: string;
  updatedAt!: string;
  author!: UserSummaryResponseDto;
}
