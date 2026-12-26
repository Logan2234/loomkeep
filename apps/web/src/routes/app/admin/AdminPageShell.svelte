<script lang="ts">
  import {
    ADMIN_PAGE_WIDTH,
    adminPageLayout,
  } from "#lib/constants/admin-layout.js";
  import type { Snippet } from "svelte";
  import AdminSearch from "./AdminSearch.svelte";

  let { pathname, children }: { pathname: string; children: Snippet } =
    $props();
  const layout = $derived(adminPageLayout(pathname));
</script>

<div
  class="mx-auto w-full px-5 py-6 md:px-8 md:py-10 {ADMIN_PAGE_WIDTH[
    layout
  ]} {layout === 'reading' ? 'v2:max-w-5xl' : ''}"
  data-admin-layout={layout}>
  <AdminSearch {pathname}>{@render children()}</AdminSearch>
</div>
