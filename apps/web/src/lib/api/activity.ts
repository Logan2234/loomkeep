import type { Domain, ProfilePreviewAudience } from "@loomkeep/shared/enums";
import { typedRequest } from "./generated/typed-request";

/** `domain` narrows the feed to one of the viewer's enabled domains. */
export const getFeed = (page = 1, domain?: Domain) =>
  typedRequest("/social/feed", {
    query: { page: String(page), ...(domain ? { domain } : {}) },
  });

export function getUserActivity(
  username: string,
  page = 1,
  profilePreview?: ProfilePreviewAudience,
) {
  return typedRequest("/social/users/{username}/activity", {
    params: { username },
    query: { page: String(page) },
    profilePreview,
  });
}
