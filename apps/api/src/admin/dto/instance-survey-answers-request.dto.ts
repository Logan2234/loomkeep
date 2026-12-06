import { INSTANCE_SURVEY_MAX_LENGTH } from "@loomkeep/shared/contracts";
import {
  AcquisitionSource,
  SurveyAudience,
  SurveyHosting,
  SurveyMedia,
  SurveyPreviousTool,
  SurveyReason,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from "class-validator";

const ADDRESS = /^[^\s@]+@[^\s@]+$/;
const MULTIPLE_CHOICE = { each: true };

/** What an administrator answers; every field is optional. */
export class InstanceSurveyAnswersRequestDto {
  /** Who the instance is for. */
  @IsOptional()
  @ApiProperty({ enum: Object.values(SurveyAudience), required: false })
  @IsIn(Object.values(SurveyAudience))
  audience?: SurveyAudience;

  /** Where the instance runs. */
  @IsOptional()
  @ApiProperty({ enum: Object.values(SurveyHosting), required: false })
  @IsIn(Object.values(SurveyHosting))
  hosting?: SurveyHosting;

  /** How they heard of Loomkeep. */
  @IsOptional()
  @ApiProperty({ enum: Object.values(AcquisitionSource), required: false })
  @IsIn(Object.values(AcquisitionSource))
  source?: AcquisitionSource;

  /** Why they host it themselves. */
  @IsOptional()
  @ApiProperty({
    enum: Object.values(SurveyReason),
    isArray: true,
    required: false,
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(Object.values(SurveyReason).length)
  @IsIn(Object.values(SurveyReason), MULTIPLE_CHOICE)
  reasons?: SurveyReason[];

  /** What the members track. */
  @IsOptional()
  @ApiProperty({
    enum: Object.values(SurveyMedia),
    isArray: true,
    required: false,
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(Object.values(SurveyMedia).length)
  @IsIn(Object.values(SurveyMedia), MULTIPLE_CHOICE)
  media?: SurveyMedia[];

  /** What the members tracked with before. */
  @IsOptional()
  @ApiProperty({
    enum: Object.values(SurveyPreviousTool),
    isArray: true,
    required: false,
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(Object.values(SurveyPreviousTool).length)
  @IsIn(Object.values(SurveyPreviousTool), MULTIPLE_CHOICE)
  previousTools?: SurveyPreviousTool[];

  /** What is missing, in their words. */
  @IsOptional()
  @IsString()
  @MaxLength(INSTANCE_SURVEY_MAX_LENGTH.missing)
  missing?: string;

  /** Where to write back; kept apart from the answers. */
  @IsOptional()
  @Matches(ADDRESS)
  @MaxLength(INSTANCE_SURVEY_MAX_LENGTH.email)
  email?: string;
}

/**
 * What a self-hosted instance sends to the hosted one: the answers, with its
 * version and its administrator's language. Nothing else is ever sent.
 */
export class InstanceSurveyReceiveRequestDto extends InstanceSurveyAnswersRequestDto {
  /** Running version, x.y.z. */
  @MaxLength(32)
  @Matches(/^\d+\.\d+\.\d+$/)
  version!: string;

  /** The administrator's interface language. */
  @IsOptional()
  @Matches(/^[a-z]{2}(-[A-Za-z]{2,4})?$/)
  locale?: string;
}
