// A platform fact, not a language one: named after the key this machine has.
export const isAppleKeyboard = (): boolean =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform);

export const modKeyLabel = (): string => (isAppleKeyboard() ? "⌘" : "Ctrl");
