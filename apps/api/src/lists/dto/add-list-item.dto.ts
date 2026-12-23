import {
  LIST_ITEM_TARGET_TYPES,
  type ListItemTargetType,
} from "@loomkeep/shared/contracts";
import { IsIn, IsString } from "class-validator";

export class AddListItemBody {
  @IsIn(LIST_ITEM_TARGET_TYPES)
  targetType!: ListItemTargetType;

  @IsString()
  targetId!: string;
}
