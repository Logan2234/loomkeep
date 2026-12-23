import { m } from "#lib/paraglide/messages.js";
import { DigestCadence } from "@loomkeep/shared/enums";

export const CADENCE_LABELS: Record<DigestCadence, () => string> = {
  [DigestCadence.DISABLED]: () => m.settings_communications_cadence_disabled(),
  [DigestCadence.WEEKLY]: () => m.settings_communications_cadence_weekly(),
  [DigestCadence.DAILY]: () => m.settings_communications_cadence_daily(),
};
