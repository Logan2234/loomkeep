export const USER_LIMITS = { displayName: 50, username: 50, bio: 500 } as const;
export const WEBAUTHN_NAME_MAX_LENGTH = 60;
export const ACQUISITION_SOURCE_OTHER_MAX_LENGTH = 80;
export const AVATAR_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;
export type AvatarMimeType = (typeof AVATAR_MIME_TYPES)[number];
export const AVATAR_MAX_DIMENSION = 512;
/** Tabs on the phone bar, its always-centred Library included. */
export const MOBILE_NAV_SHORTCUT_LIMITS = { min: 3, max: 6 } as const;
export const REQUIRED_SHORTCUT = "library";
