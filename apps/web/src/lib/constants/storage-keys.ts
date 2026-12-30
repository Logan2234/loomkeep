import type { SavedViewDomain } from "@loomkeep/shared/contracts";
export const STORAGE_KEYS = {
  theme: "lk-theme",
  motion: "lk-a11y-motion",
  contrast: "lk-a11y-contrast",
  density: "lk-a11y-density",
  navStyle: "lk-nav-style",
  mobileNav: "lk-mobile-nav",
  edgeTab: "lk-edge-tab",
  chatBubbleHidden: "lk-chat-bubble-hidden",
  railPinned: "lk-rail-pinned",
  lastKnownPrefix: "lk-last-known-",
  reviewDraftPrefix: "lk-review-draft-",
  onboardingStep: "lk-onboarding-step",
  starterPostponed: "lk-starter-postponed",
  acquisitionSourceOrder: "lk-acquisition-source-order",
  dismissedNews: "lk-news-banner-dismissed",
  reauthMethod: "lk-reauth-method",
  passkeySuggested: "lk-passkey-suggested",
  openInAppDismissed: "lk-open-in-app-dismissed",
  discoverInviteDismissed: "lk-discover-invite-dismissed",
  recentSearches: "lk-recent-searches",
  podcastsEarlyAccessDismissed: "lk-podcasts-early-access-dismissed",
  nativePushToken: "lk-native-push-token",
  pushOwner: "lk-push-owner",
  libraryView: (domain: SavedViewDomain) =>
    `lk-library-view-${domain.toLowerCase()}`,
  libraryColumns: (domain: SavedViewDomain) =>
    `lk-library-columns-${domain.toLowerCase()}`,
  libraryPosterSize: (domain: SavedViewDomain) =>
    `lk-library-poster-size-${domain.toLowerCase()}`,
};
export const LEGACY_STORAGE_KEYS = {
  lastKnownPrefix: "loomkeep.lastKnown.",
  reviewDraftPrefix: "loomkeep.reviewDraft.",
  onboardingStep: "loomkeep.onboarding-step",
  dismissedNews: "news-banner-dismissed",
  tokens: "loomkeep.tokens",
};
