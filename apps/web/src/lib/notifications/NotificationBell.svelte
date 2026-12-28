<script lang="ts">
  // Mounted once in the app layout. On desktop it's the bell in the top-right
  // corner, or an entry of the menu (bell.svelte.ts): a panel with the follow requests
  // and the latest entries, and a way to the full history. The compact shell
  // has no bell of its own — its edge tab (EdgeTab.svelte) leads to the
  // notifications page — but what keeps the badges right lives here for
  // both: live refreshes, a push opened from the system tray, and the
  // installed app's icon badge.
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getChatUnread } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import {
    getNotificationCounts,
    getNotificationHistory,
  } from "#lib/api/notifications.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getFollowRequests } from "#lib/api/social.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { notificationActions } from "#lib/notifications/actions.svelte.js";
  import { showAppBadge } from "#lib/notifications/app-badge.js";
  import {
    glow,
    panelIn,
    panelOut,
    rowIn,
    rowOut,
  } from "#lib/notifications/transitions.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onRealtimeEvent } from "#lib/realtime/socket.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { onDestroy, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import Icon from "../ui/Icon.svelte";
  import FollowRequests from "./FollowRequests.svelte";
  import NotificationRow from "./NotificationRow.svelte";
  import { bell } from "./bell.svelte.js";

  /** How many of the latest entries the bell shows; the page has the rest. */
  const PREVIEW_SIZE = 8;

  const queryClient = useQueryClient();
  const actions = notificationActions(queryClient);
  const reduced = prefersReducedMotion();
  /** What came after this lit up as it arrives; what was there doesn't. */
  const mountedAt = new Date().toISOString();

  const open = $derived(bell.open);
  /** Lines the rows up one after the other, on opening only. */
  let opening = $state(false);
  let panelEl = $state<HTMLDivElement | null>(null);

  const countsQuery = createApiQuery(() => ({
    key: keys.notifications.counts(),
    fetch: getNotificationCounts,
  }));
  const previewQuery = createApiQuery(() => ({
    key: keys.notifications.preview(),
    fetch: () => getNotificationHistory(1, { limit: PREVIEW_SIZE }),
    enabled: !layout.compact,
  }));
  const requestsQuery = createApiQuery(() => ({
    key: keys.social.followRequests(),
    fetch: getFollowRequests,
  }));
  const chatUnreadQuery = createApiQuery(() => ({
    key: keys.chat.unread(),
    fetch: getChatUnread,
    enabled: appConfig.chatEnabled,
  }));

  const entries = $derived(previewQuery.data?.items ?? []);
  const requests = $derived(requestsQuery.data ?? []);
  const unread = $derived(countsQuery.data?.unread ?? 0);
  const badge = $derived((countsQuery.data?.unseen ?? 0) + requests.length);
  $effect(() => {
    bell.badge = badge;
  });

  $effect(() =>
    onRealtimeEvent("notification", () => {
      // Arriving in front of the reader, it's seen: the counts refresh once
      // that's recorded rather than showing it for a moment.
      const onScreen = open || page.url.pathname === "/app/notifications";
      void queryClient.invalidateQueries({
        queryKey: keys.notifications.entries(),
        predicate: (query) => !onScreen || query.queryKey[2] !== "counts",
      });
      if (onScreen) actions.seen();
    }),
  );

  let lastBadge: number | null = null;
  $effect(() => {
    if (!countsQuery.data || !requestsQuery.data) return;
    if (lastBadge !== null && badge > lastBadge)
      glow(document.querySelector<HTMLElement>("[data-bell]"));
    lastBadge = badge;
  });
  $effect(() =>
    onRealtimeEvent("follow-request-changed", () => {
      void queryClient.invalidateQueries({
        queryKey: keys.social.followRequests(),
      });
    }),
  );

  // What the icon shows matches the bell and the Messages tab together.
  $effect(() => {
    const chat = appConfig.chatEnabled
      ? (chatUnreadQuery.data?.count ?? 0) + (chatUnreadQuery.data?.works ?? 0)
      : 0;
    showAppBadge(badge + chat);
  });

  // A push opened from the system tray lands with its entry's id, set by
  // the service worker: that entry is read now.
  $effect(() => {
    const id = page.url.searchParams.get("notification");
    if (!id) return;
    actions.openedFromPush(id);
    const url = new URL(page.url.href);
    url.searchParams.delete("notification");
    void goto(url, { replace: true, reset: false });
  });

  function close() {
    bell.open = false;
  }
  onDestroy(close);

  $effect(() => {
    if (!open) return;
    opening = true;
    const timer = setTimeout(() => (opening = false), reduced ? 0 : 450);
    untrack(() => actions.seen());
    return () => clearTimeout(timer);
  });

  // From a menu's entry, the panel stands beside the menu, level with the
  // entry unless the window is too low for that.
  let innerHeight = $state(0);
  const beside = $derived.by(() => {
    if (!open || !bell.trigger) return "";
    const entry = bell.trigger.getBoundingClientRect();
    const menu =
      bell.trigger.closest("[data-menu]")?.getBoundingClientRect() ?? entry;
    const room = Math.min(640, innerHeight * 0.8);
    const top = Math.max(12, Math.min(entry.top, innerHeight - room - 12));
    return `left: ${menu.right + 8}px; top: ${top}px`;
  });

  // Closes on an outside click or Escape.
  $effect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (panelEl?.contains(target) || bell.trigger?.contains(target)) return;
      close();
    }
    function onKeydown(e: KeyboardEvent) {
      if (e.key !== "Escape" || document.querySelector("[role=menu]")) return;
      close();
      bell.trigger?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });
</script>

<svelte:window bind:innerHeight />

{#if open && !layout.compact}
  <div class="fixed z-50" style={beside}>
    {@render panel("rounded-2xl")}
  </div>
{/if}

{#snippet panel(place: string)}
  <div
    bind:this={panelEl}
    in:panelIn
    out:panelOut
    role="dialog"
    aria-label={m.common_notifications()}
    class="border-border bg-surface max-h-[min(40rem,80svh)] w-[min(27rem,calc(100vw-1.5rem))] [--row-base:var(--surface)] {place} flex flex-col overflow-hidden border shadow-xl"
    class:bell-opening={opening}>
    <header class="flex items-center justify-between gap-3 px-5 pt-4.5 pb-2">
      <h2 class="font-display text-xl font-bold">
        {m.common_notifications()}
      </h2>
      {#if unread > 0}
        <button
          type="button"
          transition:fade={{ duration: reduced ? 0 : 150 }}
          class="link-accent inline-flex items-center gap-1 text-sm"
          onclick={() => actions.readAll(entries.length)}>
          <Icon name="check-check" class="h-3.5 w-3.5" />
          {m.notif_mark_all_read()}
        </button>
      {/if}
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
      {#if requests.length > 0}
        <h3 class="sr-only">
          {m.notif_follow_requests()}
        </h3>
        <FollowRequests {requests} onopen={close} />
      {/if}

      {#if entries.length > 0}
        {#if requests.length > 0}
          <h3 class="sr-only">
            {m.notif_recent()}
          </h3>
        {/if}
        <ul class="flex flex-col gap-0.5">
          {#each entries as entry, i (entry.id)}
            <li
              in:rowIn={{ flash: entry.createdAt > mountedAt }}
              out:rowOut
              class="bell-row"
              style:--i={i}>
              <NotificationRow
                {entry}
                index={i}
                onread={actions.read}
                onunread={actions.unread}
                onremove={actions.remove}
                onopen={close} />
            </li>
          {/each}
        </ul>
      {:else if requests.length === 0 && previewQuery.data}
        <div
          class="text-dim flex flex-col items-center gap-2 px-6 py-9 text-center text-sm">
          <span
            class="bg-surface-2 grid h-11 w-11 place-items-center rounded-full">
            <Icon name="bell" class="h-5 w-5" />
          </span>
          <b class="font-display text-fg text-base">
            {m.notif_empty_title()}
          </b>
          {m.notif_empty()}
        </div>
      {/if}
    </div>

    <a
      href="/app/notifications"
      onclick={close}
      class="border-border hover:bg-surface-2 hover:text-accent group flex items-center justify-center gap-1.5 border-t px-4 py-2.5 text-sm font-semibold transition-colors duration-150">
      {m.notif_see_all()}
      <Icon
        name="chevron-right"
        class="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </a>
  </div>
{/snippet}

<style>
  .section-label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem 0.25rem;
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--color-dim);
  }
  .section-label::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--color-border);
  }
  /* On opening, the rows come in one after the other. */
  .bell-opening .bell-row {
    animation: bell-row-in 240ms ease-out backwards;
    animation-delay: calc(60ms + var(--i) * 22ms);
  }
  @keyframes bell-row-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bell-opening .bell-row {
      animation: none;
    }
  }
</style>
