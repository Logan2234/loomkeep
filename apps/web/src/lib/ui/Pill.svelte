<script lang="ts">
  import type { Snippet } from "svelte";
  import { TAG_TEXT, TAG, type Tone } from "./tone";

  let {
    tone,
    title,
    class: cls = "",
    children,
  }: {
    tone: Tone;
    title?: string;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<span {title} class="{TAG} {TAG_TEXT[tone]} {cls}">
  {@render children()}
</span>
