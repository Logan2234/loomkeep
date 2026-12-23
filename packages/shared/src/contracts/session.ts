export const SESSION_NOTES_MAX_LENGTH = 1000;

export const MAX_SESSION_DURATION_MINUTES = 9999;

export const SESSION_DOMAINS = ["GAMES", "BOOKS"] as const;
export type SessionDomain = (typeof SESSION_DOMAINS)[number];
export const SESSION_FILTER_PAUSED = "PAUSED";
