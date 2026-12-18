import {
  TRACK_CREDIT_ROLES,
  type TrackCreditRole,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";

export class TrackCreditResponseDto {
  @ApiProperty({ enum: TRACK_CREDIT_ROLES })
  role!: TrackCreditRole;

  /**
   * The instrument, or the kind of vocals ("lead vocals"), in MusicBrainz's
   * English: the web translates the common ones.
   */
  detail!: string | null;

  artists!: CreatorRefResponseDto[];
}

export class TrackCreditsResponseDto {
  /** The track's MusicBrainz recording, as `MusicTrackResponseDto` gives it. */
  recordingId!: string;

  /** In `TRACK_CREDIT_ROLES` order. */
  credits!: TrackCreditResponseDto[];
}

export class MusicTrackCreditsResponseDto {
  /** Only the tracks that credit someone; empty when MusicBrainz failed. */
  tracks!: TrackCreditsResponseDto[];
}
