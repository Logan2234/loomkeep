import { typedRequest } from "#lib/api/generated/typed-request.js";

export const getEeStatus = () => typedRequest("/ee/status");

// Creates the token on first call.
export const getCalendarToken = () => typedRequest("/users/me/calendar-token");

export const regenerateCalendarToken = () =>
  typedRequest("/users/me/calendar-token/regenerate", { method: "POST" });

// Creates the token on first call.
export const getActivityFeedToken = () =>
  typedRequest("/users/me/activity-feed-token");

export const regenerateActivityFeedToken = () =>
  typedRequest("/users/me/activity-feed-token/regenerate", {
    method: "POST",
  });

// Creates the token on first call.
export const getArrToken = () => typedRequest("/users/me/arr-token");

export const regenerateArrToken = () =>
  typedRequest("/users/me/arr-token/regenerate", { method: "POST" });

/** The premium bilan of the user's streaming services. */
export const getSubscriptions = () => typedRequest("/users/me/subscriptions");

export const setSubscriptionPrice = (
  providerId: number,
  price: { amountMinor: number; currency: string },
) =>
  typedRequest("/users/me/subscriptions/{providerId}/price", {
    method: "PUT",
    params: { providerId: String(providerId) },
    body: price,
  });

export const clearSubscriptionPrice = (providerId: number) =>
  typedRequest("/users/me/subscriptions/{providerId}/price", {
    method: "DELETE",
    params: { providerId: String(providerId) },
  });
