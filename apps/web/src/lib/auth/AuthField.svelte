<script lang="ts">
  import FieldError from "#lib/ui/FieldError.svelte";
  import type { Snippet } from "svelte";

  // The V1 names a field in its placeholder, the V2 above it: there the
  // placeholder would only repeat the name.
  let {
    label,
    error,
    note,
    children,
  }: {
    label: string;
    /** What the API refused in it, shown underneath. */
    error?: string;
    /** Between the field and its error. */
    note?: Snippet;
    /** Takes the attributes its input must carry. */
    children: Snippet<
      [
        attributes: {
          id: string;
          "aria-invalid"?: "true";
          "aria-describedby"?: string;
        },
      ]
    >;
  } = $props();

  const id = $props.id();
  const errorId = `${id}-error`;
  const attributes = $derived(
    error
      ? { id, "aria-invalid": "true" as const, "aria-describedby": errorId }
      : { id },
  );
</script>

<div class="v2:block v2:[&_.input]:placeholder:text-transparent contents">
  <label for={id} class="v2:block mb-1.5 hidden text-sm font-semibold">
    {label}
  </label>
  {@render children(attributes)}
</div>
{@render note?.()}
<FieldError id={errorId} message={error} />
