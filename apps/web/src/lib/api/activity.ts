import type {
  Domain,
  Emote,
  ProfilePreviewAudience,
} from "@loomkeep/shared/enums";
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

/** `eventId` is the item's `reactions.eventId`, not its `id`. */
export const reactToActivity = (
  eventId: string,
  emote: Exclude<Emote, "DISLIKE">,
) =>
  typedRequest("/social/activity/{id}/react", {
    method: "POST",
    params: { id: eventId },
    body: { emote },
  });

export const unreactToActivity = (eventId: string) =>
  typedRequest("/social/activity/{id}/react", {
    method: "DELETE",
    params: { id: eventId },
  });

export const getActivityReactors = (eventId: string) =>
  typedRequest("/social/activity/{id}/reactors", { params: { id: eventId } });
