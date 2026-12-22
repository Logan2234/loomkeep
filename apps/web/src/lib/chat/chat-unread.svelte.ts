import { getChatUnread } from "#lib/api/chat.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";

/** Unread messages and work threads: one count for every place that shows it. */
export function useChatUnreadCount() {
  const query = createApiQuery(() => ({
    key: keys.chat.unread(),
    fetch: getChatUnread,
    enabled: appConfig.chatEnabled,
  }));

  return {
    get count() {
      return (query.data?.count ?? 0) + (query.data?.works ?? 0);
    },
  };
}
