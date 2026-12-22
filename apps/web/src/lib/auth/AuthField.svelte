<script lang="ts">
  import type { Snippet } from "svelte";

  // The V1 names a field in its placeholder, the V2 above it: there the
  // placeholder would only repeat the name.
  let {
    label,
    children,
  }: {
    label: string;
    /** Takes the id its input must carry. */
    children: Snippet<[id: string]>;
  } = $props();

  const id = $props.id();
</script>

<div class="v2:block v2:[&_.input]:placeholder:text-transparent contents">
  <label for={id} class="v2:block mb-1.5 hidden text-sm font-semibold">
    {label}
  </label>
  {@render children(id)}
</div>
