import { m } from "#lib/paraglide/messages.js";
import { getLocale } from "#lib/paraglide/runtime.js";
import { formatLanguage } from "#lib/ui/format.js";
import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import GameLanguagePill from "./GameLanguagePill.svelte";

const language = formatLanguage(getLocale());

describe("GameLanguagePill", () => {
  it("opens on the reader's language and what it covers, then the others", async () => {
    const user = userEvent.setup();
    render(GameLanguagePill, {
      languages: [
        { locale: "ja-JP", interface: true, subtitles: true, audio: true },
        {
          locale: getLocale(),
          interface: true,
          subtitles: true,
          audio: false,
        },
      ],
    });

    await user.click(
      screen.getByRole("button", {
        name: new RegExp(m.game_language_row_text({ language })),
      }),
    );

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(language)).toBeTruthy();
    expect(dialog.getByText(m.game_languages_interface())).toBeTruthy();
    expect(dialog.queryByText(m.game_languages_audio())).toBeNull();
    expect(dialog.getByText(formatLanguage("ja-JP"))).toBeTruthy();
  });

  it("says nothing when IGDB lists no language", () => {
    render(GameLanguagePill, { languages: [] });

    expect(screen.queryByRole("button")).toBeNull();
  });
});
