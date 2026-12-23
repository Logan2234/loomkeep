import { CatalogSource, EntryStatus, MediaType } from "@loomkeep/shared/enums";
import { IsIn, IsOptional, IsString } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for creating/updating a library entry from a catalogue media. */
export class UpsertEntryDto extends EntryBaseDto {
  @IsIn(Object.values(CatalogSource))
  source!: CatalogSource;

  @IsString()
  sourceId!: string;

  /** Required because TMDB movie and TV IDs live in separate namespaces. */
  @IsIn(Object.values(MediaType))
  type!: MediaType;

  @IsOptional()
  @IsIn(Object.values(EntryStatus))
  status?: EntryStatus;
}
