<script lang="ts">
  import { API_URL } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { getArrToken, regenerateArrToken } from "../api";
  import CopyLinkButton from "../feeds/CopyLinkButton.svelte";
  import FeedLink from "../feeds/FeedLink.svelte";
  import FeedLinksModal from "../feeds/FeedLinksModal.svelte";
  import FeedStep from "../feeds/FeedStep.svelte";
  import { arrDomains, arrToolNames } from "./arr-tools";

  // Import lists for Radarr and Sonarr (INT-09) and Lidarr (MUS-72), from
  // the pile or from one of the member's lists.
  let {
    list = null,
    onclose,
  }: { list?: { id: string; title: string } | null; onclose: () => void } =
    $props();

  type Tool = "radarr" | "sonarr" | "lidarr";
  const feedUrl = (tool: Tool, token: string) =>
    list
      ? `${API_URL}/lists/${list.id}/${tool}.json?token=${token}`
      : `${API_URL}/library/${tool}.json?token=${token}`;

  const domains = $derived(arrDomains());
  const tools = $derived(arrToolNames());

  // The tools' own menu labels: their UI is English-only.
  const feeds = $derived([
    ...(domains.media
      ? [
          {
            tool: "radarr" as const,
            name: "Radarr",
            title: list
              ? m.settings_arr_list_movies()
              : m.settings_arr_pile_movies(),
            copy: list
              ? m.settings_arr_copy_list_movies()
              : m.settings_arr_copy_pile_movies(),
            skipped: m.settings_arr_skipped_movies(),
            path: ["Settings", "Lists", "+", "StevenLu Custom"],
          },
          {
            tool: "sonarr" as const,
            name: "Sonarr",
            title: list
              ? m.settings_arr_list_series()
              : m.settings_arr_pile_series(),
            copy: list
              ? m.settings_arr_copy_list_series()
              : m.settings_arr_copy_pile_series(),
            skipped: m.settings_arr_skipped_series(),
            path: ["Settings", "Import Lists", "+", "Custom List"],
          },
        ]
      : []),
    ...(domains.music
      ? [
          {
            tool: "lidarr" as const,
            name: "Lidarr",
            title: list
              ? m.settings_arr_list_artists()
              : m.settings_arr_pile_artists(),
            copy: list
              ? m.settings_arr_copy_list_albums()
              : m.settings_arr_copy_pile_albums(),
            skipped: m.settings_arr_skipped_music(),
            path: ["Settings", "Import Lists", "+", "Custom List"],
          },
        ]
      : []),
  ]);

  const v2 = isUiV2();
  let tool = $state<Tool>(arrDomains().media ? "radarr" : "lidarr");
  const current = $derived(feeds.find((f) => f.tool === tool) ?? feeds[0]);

  const body = $derived.by(() => {
    if (domains.media && domains.music)
      return list
        ? m.settings_arr_list_body_all()
        : m.settings_arr_pile_body_all();
    if (domains.music)
      return list
        ? m.settings_arr_list_body_music()
        : m.settings_arr_pile_body_music();
    return list ? m.settings_arr_list_body() : m.settings_arr_pile_body();
  });
</script>

<FeedLinksModal
  title={list ? m.settings_arr_list_title({ title: list.title, tools }) : tools}
  tokenKey={keys.arrSubscribe.token()}
  getToken={getArrToken}
  regenerateToken={regenerateArrToken}
  confirm={m.settings_arr_regenerate_confirm({ tools })}
  privacy={m.settings_arr_private()}
  {onclose}>
  {#snippet children(token)}
    {#if v2}
      {#if feeds.length > 1}
        <SegmentedControl
          class="flex w-full [&>*]:flex-1 [&>*]:justify-center"
          label={tools}
          options={feeds.map((f) => ({ value: f.tool, label: f.name }))}
          value={current.tool}
          onChange={(next) => (tool = next)} />
      {/if}
      {#key current.tool}
        <ol class="mt-5 flex flex-col gap-5">
          <FeedStep n={1} title={current.copy}>
            <div class="mt-2.5 flex flex-wrap gap-2">
              <CopyLinkButton url={feedUrl(current.tool, token)} primary />
            </div>
          </FeedStep>
          <FeedStep n={2} title={m.settings_arr_open({ tool: current.name })}>
            <p class="mt-1.5 flex flex-wrap items-center gap-1.5 font-semibold">
              {#each current.path as step, i (step)}
                {#if i > 0}
                  <Icon name="chevron-right" class="text-dim h-3.5 w-3.5" />
                {/if}
                <span>{step}</span>
              {/each}
            </p>
          </FeedStep>
          <FeedStep n={3} title={m.settings_arr_paste()} />
        </ol>
      {/key}
      <p class="text-dim mt-5 text-sm">
        {current.skipped}
        {#if list}{m.settings_arr_list_follows()}{/if}
      </p>
    {:else}
      <p class="text-dim text-sm">
        {body}
      </p>
      <div class="mt-4 flex flex-col gap-4">
        {#each feeds as feed (feed.tool)}
          <FeedLink url={feedUrl(feed.tool, token)} label={feed.title}>
            {#snippet hint()}
              <p class="flex flex-wrap items-center gap-1 leading-6">
                {m.settings_arr_how_in({ tool: feed.name })}
                {#each feed.path as step, i (step)}
                  {#if i > 0}<span aria-hidden="true">›</span>{/if}
                  <kbd
                    class="border-border bg-surface text-fg rounded border px-1.5 py-0.5 font-mono text-[0.6875rem]">
                    {step}
                  </kbd>
                {/each}
                {m.settings_arr_how_paste()}
              </p>
            {/snippet}
          </FeedLink>
        {/each}
      </div>
      {#if domains.media}
        <p class="text-dim mt-4 text-xs">{m.settings_arr_skipped()}</p>
      {/if}
      {#if domains.music}
        <p class="text-dim mt-2 text-xs">{m.settings_arr_skipped_music()}</p>
      {/if}
    {/if}
  {/snippet}
</FeedLinksModal>
