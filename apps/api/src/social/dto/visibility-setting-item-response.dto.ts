import type {
  Domain,
  VisibilityAudience,
  VisibilityFacet,
} from "@loomkeep/shared/enums";

/** One cell of the visibility matrix. */
export class VisibilitySettingItemResponseDto {
  domain!: Domain;
  facet!: VisibilityFacet;
  audience!: VisibilityAudience;
}
