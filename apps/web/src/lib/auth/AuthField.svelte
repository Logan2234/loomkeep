<script lang="ts">
  import FieldError from "#lib/ui/FieldError.svelte";
  import type { Snippet } from "svelte";

  // The field is named above it: a placeholder would only repeat the name.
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

<div class="block [&_.input]:placeholder:text-transparent">
  <label for={id} class="mb-1.5 block text-sm font-semibold">
    {label}
  </label>
  {@render children(attributes)}
</div>
{@render note?.()}
<FieldError id={errorId} message={error} />
