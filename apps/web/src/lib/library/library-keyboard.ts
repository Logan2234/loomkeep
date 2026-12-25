const ITEM = "[data-library-item]";

function focusItem(element: HTMLElement | undefined) {
  if (!element) return;
  const target = element.matches("a, button, input, [tabindex]")
    ? element
    : element.querySelector<HTMLElement>("input, a, button");
  // Keyboard-driven, so the focus ring must show even where the browser
  // would not infer it from a script call.
  target?.focus({ focusVisible: true } as FocusOptions);
  element.scrollIntoView({ block: "nearest" });
}

/**
 * A library's shortcuts. J/K move to the next/previous entry, as do the arrows
 * along the mode's own axis (left/right in a grid, up/down in a list) once an
 * entry has focus. X toggles the focused one, Shift+A selects every loaded
 * one, Escape leaves selection mode, / goes to the search.
 */
export function onLibraryKeydown(
  e: KeyboardEvent,
  {
    container,
    grid,
    selecting,
    searchInput,
    onExit,
    onPick,
    onSelectLoaded,
  }: {
    container: HTMLElement | null;
    grid: boolean;
    selecting: boolean;
    searchInput: HTMLInputElement | null;
    onExit: () => void;
    /** Whether the element is an entry that could be picked. */
    onPick: (element: HTMLElement, range: boolean) => boolean;
    onSelectLoaded: () => void;
  },
) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const target = e.target as HTMLElement;
  if (
    target.closest(
      "input:not([type=checkbox]), textarea, select, [role=dialog]",
    )
  )
    return;

  if (e.key === "Escape" && selecting) {
    onExit();
    return;
  }

  if (e.key === "/" && searchInput) {
    e.preventDefault();
    searchInput.focus();
    return;
  }

  const elements = [...(container?.querySelectorAll<HTMLElement>(ITEM) ?? [])];
  const index = elements.indexOf(target.closest<HTMLElement>(ITEM)!);
  const key = e.key.toLowerCase();
  const [next, previous] = grid
    ? ["ArrowRight", "ArrowLeft"]
    : ["ArrowDown", "ArrowUp"];
  const isArrow = e.key === next || e.key === previous;
  const step =
    key === "j" || e.key === next
      ? 1
      : key === "k" || e.key === previous
        ? -1
        : 0;

  if (step !== 0 && (!isArrow || index >= 0)) {
    e.preventDefault();
    focusItem(
      elements[
        index < 0 ? 0 : Math.min(elements.length - 1, Math.max(0, index + step))
      ],
    );
  } else if (key === "x") {
    if (onPick(target, e.shiftKey)) e.preventDefault();
  } else if (e.key === "A" && e.shiftKey && selecting) {
    e.preventDefault();
    onSelectLoaded();
  }
}
