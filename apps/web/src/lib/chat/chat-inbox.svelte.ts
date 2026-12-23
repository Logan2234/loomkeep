import { getChatUnread, getConversations } from "#lib/api/chat.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import {
  matchingConversations,
  shownUnread,
} from "./conversation-presentation";

/**
 * What a full conversation list reads, on the phone's sheet as on the page:
 * the conversations, what's unread on each tab, and the friend search.
 */
export function useChatInbox() {
  const conversationsQuery = createApiQuery(() => ({
    key: keys.chat.conversations(),
    fetch: () => getConversations(),
  }));
  const unreadQuery = createApiQuery(() => ({
    key: keys.chat.unread(),
    fetch: getChatUnread,
  }));

  const conversations = $derived(conversationsQuery.data?.items ?? []);
  const unread = $derived(
    conversations.reduce((sum, c) => sum + shownUnread(c), 0),
  );
  let search = $state("");
  const shown = $derived(matchingConversations(conversations, search));

  return {
    get conversations() {
      return conversations;
    },
    get loading() {
      return conversationsQuery.loading;
    },
    get unread() {
      return unread;
    },
    get worksUnread() {
      return unreadQuery.data?.works ?? 0;
    },
    get search() {
      return search;
    },
    set search(value: string) {
      search = value;
    },
    /** The conversations matching `search`. */
    get shown() {
      return shown;
    },
  };
}
