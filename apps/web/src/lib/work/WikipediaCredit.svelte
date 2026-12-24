<script lang="ts">
  import { CC_BY_SA } from "#lib/constants/external-links.js";
  import { m } from "#lib/paraglide/messages.js";

  // What CC BY-SA asks for under a Wikipedia extract: the article, the license.
  let {
    url,
    lang,
    class: className = "",
  }: { url: string; lang?: string; class?: string } = $props();
</script>

<p class="text-dim {className} text-xs" {lang}>
  <a
    href={url}
    target="_blank"
    rel="noopener noreferrer"
    class="underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
    {m.music_wikipedia_article()}
  </a>
  ·
  <a
    href={CC_BY_SA.url}
    target="_blank"
    rel="noopener noreferrer license"
    class="underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
    {CC_BY_SA.name}
  </a>
</p>
