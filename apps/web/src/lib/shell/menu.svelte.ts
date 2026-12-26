import { useAdminUpdateAvailable } from "#lib/admin/admin-update.svelte.js";
import { useChatUnreadCount } from "#lib/chat/chat-unread.svelte.js";
import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
import { bell } from "#lib/notifications/bell.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { useReportsPendingCount } from "#lib/reports/reports-pending.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import { isDomainEnabled } from "#lib/work/domain-availability.js";
import { page } from "$app/state";
import {
  ALERTS_ENTRY,
  ALERTS_HREF,
  type Destination,
  MESSAGES_HREF,
  visibleNavSections,
} from "./navigation";

/** A line of a desktop menu, the app's or the admin's. */
export type MenuEntry = Pick<
  Destination,
  "href" | "icon" | "label" | "match" | "newBadgeKey" | "domain" | "comingSoon"
>;

export interface MenuSection {
  label?: string;
  items: MenuEntry[];
}

const ADMIN_HREF = "/app/admin";

const OVERVIEW: MenuEntry = {
  href: ADMIN_HREF,
  icon: "home",
  get label() {
    return m.common_overview();
  },
  match: (path) => path === ADMIN_HREF,
};

/**
 * What the three desktop menus list, and what waits behind each entry: the
 * admin's pages inside the administration, the app's elsewhere. A menu only
 * decides how an entry looks.
 */
export function useMenu({
  includeComingSoon = false,
  alertsInAdmin = true,
}: {
  includeComingSoon?: boolean;
  /** Off for a menu that keeps the admin's bell out of the list. */
  alertsInAdmin?: boolean;
} = {}) {
  const isV2 = isUiV2();
  const chatUnread = useChatUnreadCount();
  const reportsPending = useReportsPendingCount();
  const adminUpdate = useAdminUpdateAvailable();

  const inAdmin = $derived(page.url.pathname.startsWith(ADMIN_HREF));
  const sections: MenuSection[] = $derived(
    inAdmin
      ? [
          {
            items:
              isV2 && alertsInAdmin ? [OVERVIEW, ALERTS_ENTRY] : [OVERVIEW],
          },
          ...VISIBLE_ADMIN_NAV_GROUPS,
        ]
      : visibleNavSections(
          {
            isDomainEnabled,
            socialEnabled: appConfig.socialEnabled,
            gamificationEnabled: appConfig.gamificationEnabled,
            messages: isV2 && appConfig.chatEnabled,
            alerts: isV2,
          },
          { includeComingSoon },
        ),
  );

  return {
    get inAdmin() {
      return inAdmin;
    },
    get sections() {
      return sections;
    },
    /** How many things wait behind an entry. */
    waiting(href: string): number {
      if (href === MESSAGES_HREF) return chatUnread.count;
      if (href === ALERTS_HREF) return bell.badge;
      if (href === `${ADMIN_HREF}/reports`) return reportsPending.count;
      return 0;
    },
    /** Whether a newer version waits behind an entry. */
    hasUpdate: (href: string): boolean =>
      adminUpdate.available &&
      (href === `${ADMIN_HREF}/services` || href === ADMIN_HREF),
  };
}
