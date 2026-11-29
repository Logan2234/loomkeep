import { CreatorSource } from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";

/**
 * A person, studio or franchise credited on a work, with what it takes to
 * link to its page. Whether it is a person or a studio follows from the
 * field holding it (`directorRefs`, `studioRefs`…).
 */
export class CreatorRefResponseDto {
  @ApiProperty({ enum: CreatorSource })
  source!: CreatorSource;

  /** The creator's id in `source`. */
  id!: string;
  name!: string;
}
