import type { IconName } from "#lib/types/icon-name.js";

/** A button or a menu line of a work's page. */
export interface WorkAction {
  label: string;
  icon: IconName;
  onSelect: () => void;
  disabled?: boolean;
  /** Says why it is disabled, or more than its label. */
  hint?: string;
  danger?: boolean;
  /** A main button that no longer asks for anything: quiet, not amber. */
  quiet?: boolean;
  pressed?: boolean;
}
