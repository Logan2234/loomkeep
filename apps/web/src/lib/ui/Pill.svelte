<script lang="ts">
  import type { Snippet } from "svelte";
  import { TAG_TEXT_V2, TAG_V2, type Tone, toneClasses } from "./tone";

  let {
    tone,
    outline = false,
    small = false,
    title,
    class: cls = "",
    children,
  }: {
    tone: Tone;
    /** No tinted background. */
    outline?: boolean;
    /** The uppercase badge that sits beside a name. */
    small?: boolean;
    title?: string;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<span
  {title}
  class="{small
    ? 'rounded-full border px-1.5 py-0.5 text-[0.6rem] font-bold uppercase'
    : 'pill'} {toneClasses(tone, outline)} {TAG_V2} {TAG_TEXT_V2[tone]} {cls}">
  {@render children()}
</span>
