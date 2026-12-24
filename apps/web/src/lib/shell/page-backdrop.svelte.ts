/**
 * Whether the top of the page is a large image: what floats over it (the
 * bell) then needs a ground of its own. Set by the page's header, which takes
 * it back once scrolled past or gone.
 */
export const pageBackdrop = $state<{ behindTop: boolean }>({
  behindTop: false,
});
