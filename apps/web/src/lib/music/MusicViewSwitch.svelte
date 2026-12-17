<script lang="ts" module>
  import type { ReadonlyURL } from "$app/state";

  /** The music library's view: its albums, or the artists they credit (MUS-32). */
  export const musicView = (url: ReadonlyURL): "albums" | "artists" =>
    url.searchParams.get("vue") === "artistes" ? "artists" : "albums";
</script>

<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { m } from "#lib/paraglide/messages.js";

  const view = $derived(musicView(page.url));

  // Only `vue` changes: the library's filters in the address stay.
  function setView(next: "albums" | "artists") {
    const params = new URLSearchParams(page.url.searchParams);
    if (next === "artists") params.set("vue", "artistes");
    else params.delete("vue");
    const query = params.toString();
    void goto(query ? `?${query}` : page.url.pathname, { reset: false });
  }
</script>

<SegmentedControl
  label={m.media_view_label()}
  options={[
    // Without icons on a phone, to fit beside the page's title.
    {
      value: "albums",
      label: m.common_albums(),
      icon: layout.compact ? undefined : "library",
    },
    {
      value: "artists",
      label: m.music_view_artists(),
      icon: layout.compact ? undefined : "user",
    },
  ]}
  value={view}
  onChange={setView} />
