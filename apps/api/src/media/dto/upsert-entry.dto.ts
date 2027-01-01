import { CatalogSource, EntryStatus, MediaType } from "@loomkeep/shared/enums";
import { IsIn, IsOptional, IsString } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** A work is added or put back as any of these; the others follow from viewings. */
const ADDED_STATUSES = [
  EntryStatus.PLANNED,
  EntryStatus.WATCHING,
  EntryStatus.COMPLETED,
  EntryStatus.DROPPED,
] as const;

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
  @IsIn(ADDED_STATUSES)
  status?: (typeof ADDED_STATUSES)[number];
}
