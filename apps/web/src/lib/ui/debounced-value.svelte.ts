import { debounce } from "./debounce";

/**
 * Follows a value once it stops changing for `ms`, e.g. a search field.
 * `initial` stands until then. Call it while a component initialises.
 */
export function debouncedValue<T>(value: () => T, ms: number, initial: T) {
  let settled = $state.raw(initial);
  const debounced = debounce((next: T) => {
    settled = next;
  }, ms);

  $effect(() => {
    debounced.call(value());
    return debounced.cancel;
  });

  return {
    get current() {
      return settled;
    },
  };
}
