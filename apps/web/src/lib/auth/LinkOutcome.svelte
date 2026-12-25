<script lang="ts">
  import AuthShell from "#lib/auth/AuthShell.svelte";
  import AuthTitle from "#lib/auth/AuthTitle.svelte";
  import type { IconName } from "#lib/types/icon-name.js";
  import SealedEnvelope from "#lib/ui/SealedEnvelope.svelte";
  import type { Snippet } from "svelte";

  // What a link opened from an email did, in the V2: the envelope it came in,
  // sealed with the answer, what it means and where to go next.
  let {
    page,
    seal,
    tone = "amber",
    title,
    body,
    actions,
  }: {
    /** The page's path: what tells the shell one page from another. */
    page: string;
    /** On the envelope; its own letter until there is an answer. */
    seal?: IconName;
    tone?: "amber" | "good" | "bad";
    title: string;
    body: string;
    actions?: Snippet;
  } = $props();
</script>

<AuthShell {page}>
  <div class="flex flex-1 flex-col justify-center lg:flex-none">
    {#key seal}<SealedEnvelope {seal} {tone} />{/key}
    <div class="mt-8" aria-live="polite">
      <AuthTitle>{title}</AuthTitle>
      <p class="text-soft leading-relaxed wrap-anywhere">{body}</p>
    </div>
    {#if actions}
      <div class="mt-7 flex flex-col gap-2.5">{@render actions()}</div>
    {/if}
  </div>
</AuthShell>
