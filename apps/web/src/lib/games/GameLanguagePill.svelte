<script lang="ts">
  import type { GameLanguageDto } from "#lib/api/generated/contracts.js";
  import { formatLanguage } from "#lib/ui/format.js";
  import {
    gameLanguageLevel,
    groupLanguages,
    viewerLanguageFirst,
  } from "#lib/games/game-languages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";

  // Whether a game exists in the viewer's language, in the hero next to its
  // platforms; a tap lists every language IGDB knows, with what it covers.
  let { languages }: { languages: GameLanguageDto[] } = $props();

  const locale = getLocale();
  const level = $derived(gameLanguageLevel(languages, locale));
  const language = formatLanguage(locale);
  const rows = $derived(viewerLanguageFirst(languages, locale));
  const isMine = (row: GameLanguageDto) =>
    row.locale.split("-")[0].toLowerCase() === locale.split("-")[0];

  let open = $state(false);

  const groups = $derived(groupLanguages(languages, locale));
  const covers = (l: GameLanguageDto) => {
    if (l.subtitles && l.interface) return m.game_languages_text();
    if (l.audio && !l.subtitles && !l.interface)
      return m.game_languages_voices_only();
    if (!l.audio && l.subtitles) return m.game_languages_subtitles_only();
    if (!l.audio && l.interface) return m.game_languages_interface_only();
    return joinWords(l);
  };
  // Voices with half of the text: rare enough to be spelled out.
  const joinWords = (l: GameLanguageDto) =>
    [
      l.audio && m.game_languages_audio(),
      l.subtitles && m.game_languages_subtitles(),
      l.interface && m.game_languages_interface(),
    ]
      .filter(Boolean)
      .join(", ");
</script>

{#if level}
  {@const others = rows.filter((row) => !isMine(row)).length}
  <button
    type="button"
    class="ink-link decoration-dim/50 hover:text-accent text-left underline underline-offset-4 transition-colors first-letter:uppercase hover:decoration-current"
    onclick={() => (open = true)}>
    {[
      level === "full"
        ? m.game_language_row_full({ language })
        : level === "text"
          ? m.game_language_row_text({ language })
          : m.game_language_none({ language }),
      others > 0 && m.game_languages_others({ count: others }),
    ]
      .filter(Boolean)
      .join(", ")}
  </button>
{/if}

{#snippet cover(icon: IconName, label: string, on: boolean)}
  {#if on}
    <li class="flex items-center gap-1.5">
      <Icon name={icon} class="text-success h-4.5 w-4.5" />
      {label}
    </li>
  {/if}
{/snippet}

{#snippet group(title: string, list: GameLanguageDto[], detailed: boolean)}
  {#if list.length > 0}
    <section>
      <h3 class="text-dim mb-2 text-sm font-semibold">{title}</h3>
      <ul class="bg-bg divide-surface-2 divide-y rounded-[14px] px-3.5">
        {#each list as row (row.locale)}
          <li class="flex min-h-11 items-center justify-between gap-3 py-2">
            <span class="first-letter:uppercase">
              {formatLanguage(row.locale)}
            </span>
            {#if detailed}
              <span class="text-dim text-right text-sm">{covers(row)}</span>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

{#if open}
  <Modal title={m.game_languages_title()} onclose={() => (open = false)}>
    <div class="flex flex-col gap-5">
      <div
        class="rounded-2xl px-4 py-3.5 {groups.mine
          ? 'bg-accent/10'
          : 'bg-surface-2'}">
        <p class="font-display text-xl font-extrabold first-letter:uppercase">
          {language}
        </p>
        {#if groups.mine}
          {@const { audio, subtitles, interface: menus } = groups.mine}
          <ul
            class="text-soft mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-semibold">
            {@render cover("volume", m.game_languages_audio(), audio)}
            {@render cover("message", m.game_languages_subtitles(), subtitles)}
            {@render cover("monitor", m.game_languages_interface(), menus)}
          </ul>
        {:else}
          <p class="text-dim mt-1 text-sm">{m.game_languages_missing()}</p>
        {/if}
      </div>
      {@render group(m.game_languages_all(), groups.full, false)}
      {@render group(m.game_languages_partial(), groups.partial, true)}
      <p class="text-dim text-sm">{m.game_languages_source()}</p>
    </div>
  </Modal>
{/if}
