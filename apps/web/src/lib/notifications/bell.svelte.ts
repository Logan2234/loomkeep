/**
 * The bell's state, shared between what draws it (a floating button in the
 * V1, an entry of the desktop menus in the V2) and NotificationBell, which
 * fetches the counts and holds the panel.
 */
export const bell = $state<{
  open: boolean;
  /** New entries and follow requests. */
  badge: number;
  /** What opened the panel: it hangs from it, and gives it the focus back. */
  trigger: HTMLElement | null;
}>({ open: false, badge: 0, trigger: null });

/**
 * A menu's entry opens the panel in place. It is still a link: a modified
 * click opens the page in a tab, as any other entry would.
 */
function onBellClick(event: MouseEvent): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  bell.trigger = event.currentTarget as HTMLElement;
  bell.open = !bell.open;
}

/** What makes a menu's entry the bell. */
export const bellLink = () => ({
  "data-bell": "",
  "aria-haspopup": "dialog" as const,
  "aria-expanded": bell.open,
  onclick: onBellClick,
});
