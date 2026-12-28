import { m } from "#lib/paraglide/messages.js";

export const DARK_THEME = {
  mode: "dark" as const,
  get label() {
    return m.common_theme_dark();
  },
  bg: "#0e0f13",
  line: "#6d7282",
  accent: "#f5b841",
};

export const LIGHT_THEME = {
  mode: "light" as const,
  get label() {
    return m.common_theme_light();
  },
  bg: "#f7f5f3",
  line: "#8b8f99",
  accent: "#f5b841",
};

export const THEME_DEFINITIONS = [
  // Drawn from the two below, split along a diagonal.
  {
    ...DARK_THEME,
    mode: "system" as const,
    get label() {
      return m.common_system();
    },
  },
  DARK_THEME,
  LIGHT_THEME,
];

export type ThemeDefinition = (typeof THEME_DEFINITIONS)[number];
