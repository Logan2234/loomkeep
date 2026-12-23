/** A link as typed in a message: the punctuation closing a sentence isn't part of it. */
export const MESSAGE_LINK = /https?:\/\/[^\s<>]+[^\s<>.,;:!?)\]'"]/g;

/** The distinct links of a message, in order. */
export const messageLinks = (text: string): string[] => [
  ...new Set(text.match(MESSAGE_LINK) ?? []),
];
