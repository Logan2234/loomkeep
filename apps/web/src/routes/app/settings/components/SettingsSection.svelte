<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";

  import { TABLET_QUERY } from "#lib/constants/media-queries.js";

  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import type { Snippet } from "svelte";
  import { findSection, sectionHref } from "../nav";

  let {
    slug,
    subtitle = true,
    children,
  }: {
    slug: string;
    /** False when the page's first block already says it. */
    subtitle?: boolean;
    children: Snippet;
  } = $props();

  const section = $derived(findSection(slug));
  const desktop = new MediaQuery(TABLET_QUERY);
</script>

{#if section}
  <PageHeader
    title={section.label}
    subtitle={subtitle ? section.description : undefined}
    icon={section.icon}
    isNew={section.newBadgeKey ? isFeatureNew(section.newBadgeKey) : false}
    back={section.parent
      ? sectionHref(section.parent)
      : desktop.current
        ? "/app/profile"
        : "/app/settings"}
    class="v2:mb-7 mb-6" />
{/if}

{@render children()}
