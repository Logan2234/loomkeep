import { ProfilePreviewAudience } from "@loomkeep/shared/enums";
import { profilePath } from "@loomkeep/shared/rules";

/** Your own profile, as `audience` sees it. */
export function profilePreviewHref(
  username: string,
  audience: ProfilePreviewAudience,
): string {
  return `${profilePath(username)}?as=${audience.toLowerCase()}`;
}

/**
 * The audience an `?as=` link asks for, if the profile offers it; else the
 * first one it offers (none for a Figurant, whom nobody sees).
 */
export function resolveProfilePreview(
  asParam: string | null,
  offered: readonly ProfilePreviewAudience[],
): ProfilePreviewAudience | undefined {
  const asked = Object.values(ProfilePreviewAudience).find(
    (a) => a.toLowerCase() === asParam,
  );
  return asked && offered.includes(asked) ? asked : offered[0];
}
