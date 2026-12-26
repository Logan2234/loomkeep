<script lang="ts">
  import { CC_BY_SA } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";

  // The credit under a Wikipedia extract.
  let {
    url,
    lang,
    linkClass,
  }: { url: string; lang?: string; linkClass: string } = $props();
</script>

<p class="text-dim mt-2 text-xs" {lang}>
  <a href={url} target="_blank" rel="noopener noreferrer" class={linkClass}>
    {m.music_wikipedia_article()} ↗
  </a>,
  <a
    href={CC_BY_SA.url}
    target="_blank"
    rel="noopener noreferrer license"
    class={linkClass}>
    {CC_BY_SA.name} ↗
  </a>
</p>
