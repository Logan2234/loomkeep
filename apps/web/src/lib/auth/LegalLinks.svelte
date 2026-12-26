<script lang="ts">
  import * as env from "$app/env/public";
  import { signalVersionLinkClicked } from "#lib/api/client.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { legalDocumentUrls } from "#lib/shell/legal-documents.js";
  import { m } from "#lib/paraglide/messages.js";
  import { GITHUB_REPO_URL } from "../constants/external-links";
  import BetaBadge from "../premium/BetaBadge.svelte";

  // Alignment lives in the default rather than in the base classes: Tailwind
  // resolves conflicting utilities by stylesheet order, not by the order they
  // appear in the attribute, so `items-center` in the base would always beat
  // an `items-start` passed in here.
  let {
    class: cls = "items-center px-4 text-center",
    version = true,
  }: {
    class?: string;
    /** The app version and repository link under the legal ones. */
    version?: boolean;
  } = $props();

  // The legal notice, accessibility and transparency pages are loomkeep.app's.
  const links = $derived.by(() => {
    const documents = legalDocumentUrls();
    const hosted = isHostedInstance();
    return [
      {
        href: hosted ? "/legal/legal-notice" : "",
        label: m.common_legal_notice(),
      },
      { href: documents.privacy, label: m.common_privacy() },
      { href: documents.terms, label: m.common_terms() },
      {
        href: hosted ? "/legal/accessibility" : "",
        label: m.accessibility_page_title(),
      },
      {
        href: hosted && appConfig.socialEnabled ? "/legal/transparency" : "",
        label: m.common_transparency(),
      },
    ].filter((link) => link.href);
  });
</script>

<footer class="border-border text-dim flex flex-col gap-4 py-5 text-xs {cls}">
  <nav aria-label={m.common_legal_information()} class="flex flex-wrap gap-y-1">
    {#each links as link, i (link.href)}
      {#if i > 0}<span class="mx-1.5">·</span>{/if}
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        onclick={() => auth.isLoggedIn && signalVersionLinkClicked()}
        class="btn-text font-normal">
        {link.label}
      </a>
    {/each}
  </nav>

  {#if version}
    <p class="flex gap-2">
      <!-- Held back until the version lands: the label interpolates it, so an
         empty config rendered a bare "Loomkeep v" for as long as
         /api/config took. `invisible` keeps the footer from shifting. -->
      <a
        href={GITHUB_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        onclick={() => auth.isLoggedIn && signalVersionLinkClicked()}
        class="btn-text font-normal {appConfig.version ? '' : 'invisible'}">
        {m.app_version({ version: appConfig.version })}
        {#if appConfig.gitSha && appConfig.gitSha !== "unknown"}
          <span>({appConfig.gitSha})</span>
        {/if}
      </a>
      {#if env.PUBLIC_IS_BETA === "true"}<BetaBadge />{/if}
    </p>
  {/if}
</footer>
