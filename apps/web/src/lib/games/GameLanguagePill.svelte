<script lang="ts">
  import type { GameLanguageDto } from "#lib/api/generated/contracts.js";
  import { formatLanguage } from "#lib/ui/format.js";
  import {
    gameLanguageLevel,
    viewerLanguageFirst,
  } from "#lib/games/game-languages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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

  const v2 = isUiV2();

  let open = $state(false);
</script>

{#if level && v2}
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
{:else if level}
  <button
    type="button"
    class="rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors {level ===
    'full'
      ? 'border-success text-success'
      : level === 'text'
        ? 'border-accent text-accent'
        : 'border-border text-dim'}"
    onclick={() => (open = true)}>
    {level === "full"
      ? m.game_language_full({ language })
      : level === "text"
        ? m.game_language_text({ language })
        : m.game_language_none({ language })}
  </button>
{/if}

{#if open}
  <Modal title={m.game_languages_title()} onclose={() => (open = false)}>
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="text-dim text-micro font-mono tracking-wide uppercase">
            <th class="py-1.5 pr-3 text-left font-normal">
              {m.common_language()}
            </th>
            <th class="px-2 py-1.5 font-normal">
              {m.game_languages_interface()}
            </th>
            <th class="px-2 py-1.5 font-normal">
              {m.game_languages_subtitles()}
            </th>
            <th class="px-2 py-1.5 font-normal">{m.game_languages_audio()}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.locale)}
            <tr
              class="border-surface-2 border-t"
              class:font-semibold={isMine(row)}>
              <td class="py-1.5 pr-3">{formatLanguage(row.locale)}</td>
              {#each [row.interface, row.subtitles, row.audio] as supported, i (i)}
                <td class="px-2 py-1.5 text-center">
                  {#if supported}
                    <Icon name="check" class="text-success inline h-4 w-4" />
                    <span class="sr-only">{m.common_yes()}</span>
                  {:else}
                    <span class="text-dim" aria-hidden="true">–</span>
                    <span class="sr-only">{m.common_no()}</span>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-dim mt-3 text-xs">{m.game_languages_source()}</p>
  </Modal>
{/if}
