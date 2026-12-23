import { BookSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

/** A persisted book referenced by at least one user (on-demand cache). */
export class BookItemResponseDto {
  id!: string;
  title!: string;
  authors!: string[];
  coverUrl!: string | null;
  pageCount!: number | null;

  @ApiProperty({ enum: BookSource })
  canonicalSource!: BookSource;

  /** External ID in `canonicalSource`, used to address the book detail page. */
  sourceId!: string;

  /** Year it first came out; null when the catalogue has no date. */
  releaseYear!: number | null;
}
