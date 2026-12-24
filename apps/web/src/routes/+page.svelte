<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import * as env from "$app/env/public";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { PageProps } from "./$types";
  import LandingV1 from "./components/LandingV1.svelte";

  let { data }: PageProps = $props();

  const hosted = isHostedInstance();

  // A private instance can skip its landing page for whoever isn't signed in.
  $effect(() => {
    if (
      !hosted &&
      bootstrap.ready &&
      appConfig.redirectVisitorsEnabled &&
      !auth.isLoggedIn
    ) {
      void goto("/login", { replace: true });
    }
  });

  $effect(() => {
    void bootstrap.ready;
    void appConfig.registrationEnabled;
    if (!env.PUBLIC_UMAMI_WEBSITE_ID) return;
    document.querySelectorAll<HTMLAnchorElement>("a").forEach((a) => {
      if (
        a.host !== window.location.host &&
        !a.hasAttribute("data-umami-event")
      ) {
        a.setAttribute("data-umami-event", "outbound-link-click");
        a.setAttribute("data-umami-event-url", a.href);
      }
    });
  });

  // schema.org description for search engines. Kept to what the page itself
  // states (free, web and Android): no rating, which Google penalises when it
  // isn't backed by visible reviews. `<` is escaped so no text can close the
  // script tag early, and the closing tag is written `<\/script>` because a
  // literal one would end this component's own <script> block.
  /* eslint-disable no-useless-escape */
  const structuredDataTag = $derived(
    `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: m.common_loomkeep(),
      description: m.landing_meta_description(),
      url: `${page.url.origin}/`,
      image: `${page.url.origin}/og.png`,
      applicationCategory: "EntertainmentApplication",
      operatingSystem: "Web, Android",
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    }).replaceAll("<", "\\u003c")}<\/script>`,
  );
  /* eslint-enable no-useless-escape */
</script>

<svelte:head>
  <title>{m.common_loomkeep()} — {m.landing_meta_tagline()}</title>
  <meta name="description" content={m.landing_meta_description()} />
  <!-- The poster wall's CDNs: opening the connections while the page parses
       saves a DNS + TLS round trip on each before the first poster. Open
       Library and Cover Art Archive redirect to archive.org, where a
       preconnect gains little. -->
  <link rel="preconnect" href="https://image.tmdb.org" />
  <link rel="preconnect" href="https://images.igdb.com" />
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- static JSON, `<` escaped above -->
  {@html structuredDataTag}

  {#if env.PUBLIC_UMAMI_WEBSITE_ID && env.PUBLIC_UMAMI_SCRIPT_URL}
    <script
      defer
      src={env.PUBLIC_UMAMI_SCRIPT_URL}
      data-website-id={env.PUBLIC_UMAMI_WEBSITE_ID}
      data-domains={page.url.hostname}
      data-performance="true"></script>
  {/if}
</svelte:head>

{#if data.LandingV2}
  <data.LandingV2 />
{:else}
  <LandingV1 />
{/if}
