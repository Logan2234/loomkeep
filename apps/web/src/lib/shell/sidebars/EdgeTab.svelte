<script lang="ts">
  // Alerts and Messages on a phone: a tab peeking from the edge of the
  // screen, its badge counting both, its icon the last of the two to have
  // brought something. A tap fans the two out. It opens on a
  // tap, never a swipe: a swipe in from the edge is Android's back gesture.
  // A long press lifts it, to drop it anywhere along either edge — the place
  // is remembered on this phone. It draws back a little while the page
  // scrolls down, and comes out again when it scrolls up or stops.
  import { leanOnRise, popOnRise, ringWhen } from "#lib/ui/pop.js";
  import { cappedCount } from "#lib/ui/format.js";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getChatUnread } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { getNotificationCounts } from "#lib/api/notifications.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getFollowRequests } from "#lib/api/social.js";
  import { portal } from "#lib/actions/portal.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { fanBurst } from "#lib/library/library-fan.js";
  import { EDGE_TAB_Y, mobileNav } from "#lib/shell/mobile-nav.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { fade } from "svelte/transition";

  const reduced = prefersReducedMotion();
  const LIFT_MS = 450;
  /** A finger moving further than this before the lift is scrolling, not pressing. */
  const SLOP = 8;
  const IDLE_SHOW_MS = 900;
  /** How far the two actions sit from the tab's centre. */
  const ACTION_X = 96;
  const ACTION_Y = 52;
  /** How far it leans out when something comes in. */
  const LEAN = 14;

  const countsQuery = createApiQuery(() => ({
    key: keys.notifications.counts(),
    fetch: getNotificationCounts,
  }));
  const requestsQuery = createApiQuery(() => ({
    key: keys.social.followRequests(),
    fetch: getFollowRequests,
  }));
  const chatQuery = createApiQuery(() => ({
    key: keys.chat.unread(),
    fetch: getChatUnread,
    enabled: appConfig.chatEnabled,
  }));
  const alerts = $derived(
    (countsQuery.data?.unseen ?? 0) + (requestsQuery.data?.length ?? 0),
  );
  const messages = $derived(
    appConfig.chatEnabled
      ? (chatQuery.data?.count ?? 0) + (chatQuery.data?.works ?? 0)
      : 0,
  );
  const unread = $derived(alerts + messages);

  // What came in last while the app was open. On opening it, nothing says which
  // of the two came first: the bell stands for both.
  let latest = $state<"alerts" | "messages">("alerts");
  let known: { alerts?: number; messages?: number } = {};
  $effect(() => {
    if (!countsQuery.data || !requestsQuery.data) return;
    if (known.alerts !== undefined && alerts > known.alerts) latest = "alerts";
    known.alerts = alerts;
  });
  $effect(() => {
    if (!chatQuery.data) return;
    if (known.messages !== undefined && messages > known.messages)
      latest = "messages";
    known.messages = messages;
  });
  const icon = $derived<IconName>(
    messages > 0 && (alerts === 0 || latest === "messages")
      ? "message"
      : "bell",
  );

  const place = $derived(mobileNav.edgeTab);
  const right = $derived(place.side === "right");

  // In a conversation, never over the button that sends: above the field,
  // however short the screen.
  const top = $derived(
    page.url.pathname.startsWith("/app/messages/")
      ? `min(${place.y * 100}%, 100% - var(--bottom-bar-space) - 6.5rem)`
      : `${place.y * 100}%`,
  );

  let open = $state(false);
  let tucked = $state(false);
  let lifted = $state<{ x: number; y: number } | null>(null);
  let centre = $state({ x: 0, y: 0 });

  let press: { x: number; y: number; id: number; moved: boolean } | null = null;
  let liftTimer: ReturnType<typeof setTimeout> | undefined;
  let swallowClick = false;

  const actions = $derived<
    {
      id: string;
      label: string;
      icon: IconName;
      count: number;
      href?: string;
      dy: number;
    }[]
  >([
    {
      id: "alerts",
      label: m.nav_notifications_short(),
      icon: "bell",
      count: alerts,
      href: "/app/notifications",
      dy: -ACTION_Y,
    },
    {
      id: "messages",
      label: m.chat_title(),
      icon: "message",
      count: messages,
      dy: ACTION_Y,
    },
  ]);

  $effect(() => {
    void page.url.pathname;
    open = false;
  });

  $effect(() => {
    let last = scrollY;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const y = scrollY;
      if (y > last + 6 && y > 40 && !open) tucked = true;
      else if (y < last - 6) tucked = false;
      last = y;
      clearTimeout(idle);
      idle = setTimeout(() => (tucked = false), IDLE_SHOW_MS);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      clearTimeout(idle);
    };
  });

  function toggle(tab: HTMLElement) {
    if (!appConfig.chatEnabled) {
      void goto("/app/notifications");
      return;
    }
    if (open) {
      open = false;
      return;
    }
    const rect = tab.getBoundingClientRect();
    centre = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    tucked = false;
    open = true;
  }

  function onpointerdown(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    press = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    clearTimeout(liftTimer);
    liftTimer = setTimeout(() => {
      if (!press || press.moved) return;
      open = false;
      lifted = { x: press.x, y: press.y };
    }, LIFT_MS);
  }

  function onpointermove(event: PointerEvent) {
    if (!press || event.pointerId !== press.id) return;
    if (lifted) {
      lifted = { x: event.clientX, y: event.clientY };
      return;
    }
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP) {
      press.moved = true;
      clearTimeout(liftTimer);
    }
  }

  function onpointerup(event: PointerEvent) {
    clearTimeout(liftTimer);
    if (!press || event.pointerId !== press.id) return;
    press = null;
    if (!lifted) return;
    const drop = lifted;
    lifted = null;
    mobileNav.placeEdgeTab({
      side: drop.x < innerWidth / 2 ? "left" : "right",
      y: Math.min(
        EDGE_TAB_Y.max,
        Math.max(EDGE_TAB_Y.min, drop.y / innerHeight),
      ),
    });
    swallowClick = true;
    setTimeout(() => (swallowClick = false));
  }

  function onpointercancel() {
    clearTimeout(liftTimer);
    press = null;
    lifted = null;
  }

  function onclick(event: MouseEvent) {
    if (swallowClick || press?.moved) return;
    toggle(event.currentTarget as HTMLElement);
  }

  function openMessages() {
    open = false;
    chat.show();
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (open && event.key === "Escape") open = false;
  }} />

<button
  type="button"
  aria-label={unread > 0
    ? m.nav_edge_tab_unread({ count: unread })
    : m.nav_edge_tab()}
  aria-expanded={appConfig.chatEnabled ? open : undefined}
  aria-controls={appConfig.chatEnabled ? "edge-tab-actions" : undefined}
  use:leanOnRise={{ count: unread, by: right ? -LEAN : LEAN }}
  class="fixed z-[29] grid size-14 touch-none place-items-center rounded-full border shadow-lg transition-[translate,scale,background-color,color] duration-200 select-none after:absolute after:-inset-y-1.5 {right
    ? 'after:right-0 after:-left-3'
    : 'after:-right-3 after:left-0'} motion-reduce:transition-none {open
    ? 'border-accent bg-accent text-accent-fg'
    : 'border-border bg-surface text-accent'} {lifted
    ? 'scale-110 shadow-2xl transition-none'
    : tucked
      ? right
        ? 'translate-x-3.5'
        : '-translate-x-3.5'
      : ''}"
  style={lifted
    ? `left: calc(${lifted.x}px - 1.75rem); top: calc(${lifted.y}px - 1.75rem)`
    : `${right ? "right" : "left"}: -1.5rem; top: calc(${top} - 1.75rem)`}
  {onclick}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onpointercancel}>
  <span
    use:popOnRise={messages}
    class="absolute {lifted ? '' : right ? 'left-1.5' : 'right-1.5'}">
    <span use:ringWhen={alerts} class="block" data-edge-icon={icon}>
      <Icon name={icon} class="h-5 w-5" />
    </span>
  </span>
  {#if unread > 0 && !open}
    <span
      use:popOnRise={unread}
      class="bg-accent text-accent-fg ring-bg absolute -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.7rem] font-bold ring-2 {right
        ? '-left-1.5'
        : '-right-1.5'}"
      aria-hidden="true">
      {cappedCount(unread, 9)}
    </span>
  {/if}
</button>

{#if open}
  <div use:portal class="contents">
    <button
      type="button"
      tabindex="-1"
      aria-label={m.common_close()}
      class="fixed inset-0 z-[28] bg-black/45"
      transition:fade|global={{ duration: reduced ? 0 : 180 }}
      onclick={() => (open = false)}></button>
    <ul id="edge-tab-actions" aria-label={m.nav_edge_tab()} class="contents">
      {#each actions as action, i (action.id)}
        {@const dx = right ? -ACTION_X : ACTION_X}
        <li class="contents">
          <svelte:element
            this={action.href ? "a" : "button"}
            href={action.href}
            type={action.href ? undefined : "button"}
            onclick={action.href ? () => (open = false) : openMessages}
            class="group fixed z-[31] flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 outline-none"
            style="left: {centre.x + dx}px; top: {centre.y + action.dy}px"
            in:fanBurst|global={{ dx, dy: action.dy, delay: i * 30, reduced }}
            out:fanBurst|global={{ dx, dy: action.dy, reduced }}>
            <span
              class="bg-surface border-border text-accent group-active:bg-accent group-active:text-accent-fg group-focus-visible:outline-accent relative grid size-14 place-items-center rounded-full border shadow-lg outline-offset-2 transition-colors duration-150 group-focus-visible:outline-2">
              <Icon name={action.icon} class="h-6 w-6" />
              {#if action.count > 0}
                <span
                  class="bg-accent text-accent-fg ring-surface absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[0.65rem] font-bold ring-2">
                  {cappedCount(action.count, 9)}
                </span>
              {/if}
            </span>
            <span
              class="text-xs font-bold whitespace-nowrap text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.75)]">
              {action.label}
            </span>
          </svelte:element>
        </li>
      {/each}
    </ul>
  </div>
{/if}
