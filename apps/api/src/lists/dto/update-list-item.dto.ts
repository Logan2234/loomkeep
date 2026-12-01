import { LIST_LIMITS } from "@loomkeep/shared/contracts";
import { IsOptional, IsString, MaxLength } from "class-validator";

/** `PATCH /lists/:id/items/:itemId` body. Null or blank clears the note. */
export class UpdateListItemBody {
  @IsOptional()
  @IsString()
  @MaxLength(LIST_LIMITS.itemNote)
  note!: string | null;
}
