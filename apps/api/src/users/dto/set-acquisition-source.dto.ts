import { ACQUISITION_SOURCE_OTHER_MAX_LENGTH } from "@loomkeep/shared/contracts";
import { AcquisitionSource } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class SetAcquisitionSourceDto {
  @ApiProperty({ enum: Object.values(AcquisitionSource) })
  @IsIn(Object.values(AcquisitionSource))
  source!: AcquisitionSource;

  /** Free text, only with `OTHER`. */
  @IsOptional()
  @IsString()
  @MaxLength(ACQUISITION_SOURCE_OTHER_MAX_LENGTH)
  other?: string;
}
