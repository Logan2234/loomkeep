<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { fly } from "svelte/transition";

  let {
    id,
    message,
    class: className = "-mt-2",
  }: {
    /** Referenced by the input's `aria-describedby`, where it has one — the
     * checkbox errors on the register form don't. */
    id?: string;
    message: string | undefined;
    class?: string;
  } = $props();

  const reduced = prefersReducedMotion();

  // The refused field shakes its head once (V2): the message under it is easy
  // to miss when the button is what one looks at.
  function refuse(node: HTMLElement) {
    if (!isUiV2() || reduced) return;
    const field =
      (id &&
        document.querySelector(`[aria-describedby~="${CSS.escape(id)}"]`)) ||
      node.parentElement?.querySelector(".input");
    field?.animate?.(
      [
        { translate: "0" },
        { translate: "-6px" },
        { translate: "5px" },
        { translate: "-3px" },
        { translate: "0" },
      ],
      { duration: 320, easing: "ease-out" },
    );
  }
</script>

{#if message}
  <p
    {id}
    use:refuse
    class="text-danger text-xs {className}"
    transition:fly={{ y: reduced ? 0 : -4, duration: reduced ? 0 : 160 }}>
    {message}
  </p>
{/if}
