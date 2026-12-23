import type { SendAdminTestPushDto } from "#lib/api/generated/contracts.js";
import { alertLabel } from "#lib/constants/alert-labels.js";
import { m } from "#lib/paraglide/messages.js";
import { ALERTS, AlertGroup, PUSH_SAMPLE_KEYS } from "@loomkeep/shared/catalog";

const GROUPS: Record<AlertGroup, () => string> = {
  [AlertGroup.ACTIVITY]: m.common_activity,
  [AlertGroup.RELEASES]: m.push_channel_releases,
  [AlertGroup.ACCOUNT]: m.common_account,
  [AlertGroup.SECURITY]: m.common_security,
  [AlertGroup.ADMIN]: m.common_admin,
  [AlertGroup.ANNOUNCEMENTS]: m.push_channel_announcements,
};

/** The alerts whose push the admin can send a sample of, labelled and grouped. */
/** An alert `POST /admin/push/test` can send a sample of. */
export type PushSampleKey = NonNullable<SendAdminTestPushDto["type"]>;

export function pushSampleOptions(): {
  value: PushSampleKey;
  label: string;
  group: string;
}[] {
  return PUSH_SAMPLE_KEYS.map((key) => ({
    // The route's schema lists exactly PUSH_SAMPLE_KEYS.
    value: key as PushSampleKey,
    label: alertLabel(key),
    group: GROUPS[ALERTS[key].group](),
  }));
}
