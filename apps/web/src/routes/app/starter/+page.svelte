<script lang="ts">
  import {
    STARTER_DOMAINS,
    type StarterDomain,
  } from "@loomkeep/shared/catalog";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { m } from "#lib/paraglide/messages.js";
  import StarterWall from "#lib/starter/StarterWall.svelte";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { SIDEWAYS_PHONE_QUERY } from "#lib/constants/media-queries.js";
  import { MediaQuery } from "svelte/reactivity";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";

  const asked = page.url.searchParams.get("domain") as StarterDomain | null;
  const initialDomain =
    asked && STARTER_DOMAINS.includes(asked) ? asked : undefined;

  // A short phone: the card needs the room of the lead.
  const short = new MediaQuery("(max-height: 800px)");

  const sideways = new MediaQuery(SIDEWAYS_PHONE_QUERY);

  // Nothing to deal without video, games or books: the page is unreachable.
  $effect(() => {
    if (bootstrap.ready && !STARTER_DOMAINS.some(isDomainEnabled))
      void goto("/app");
  });
</script>

<!-- The page is exactly the screen: the deck grows into whatever the header
     and the keys leave, and the keys sit at its foot. -->
<div
  class="mx-auto flex flex-col px-4 {sideways.current
    ? 'max-w-4xl pt-1 pb-6'
    : 'max-w-xl pt-6 pb-4 md:max-w-4xl md:pt-8'} {layout.compact
    ? 'h-[calc(100dvh-env(safe-area-inset-top)-var(--bottom-bar-space))]'
    : 'h-dvh'}">
  <PageHeader
    back="/app"
    backInHistory
    icon="sparkles"
    title={m.starter_title()}
    subtitle={short.current ? undefined : m.starter_lead()} />
  <div class="min-h-0 w-full flex-1">
    <StarterWall
      {initialDomain}
      aside={layout.compact || !layout.oneColumn}
      backdrop
      onfinish={() => goto("/app")} />
  </div>
</div>
