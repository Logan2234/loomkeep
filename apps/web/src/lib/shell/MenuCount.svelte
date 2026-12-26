<script lang="ts">
  import { cappedCount } from "#lib/ui/format.js";
  import { popOnRise } from "#lib/ui/pop.js";

  // What waits behind an entry of the menu. It pops when something comes in.
  let {
    count,
    max,
    class: cls,
    ...rest
  }: {
    count: number;
    max: 9 | 99;
    class: string;
    "aria-hidden"?: "true";
  } = $props();
</script>

<!-- Mounted at zero too, or the first arrival would have nothing to pop. -->
<span class="{cls} {count > 0 ? '' : 'hidden'}" use:popOnRise={count} {...rest}>
  {cappedCount(count, max)}
</span>
