import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { fieldText, focusField } from "#lib/test/field.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommentComposer, { type CommentDraft } from "./CommentComposer.svelte";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
}));

beforeEach(() => {
  layout.compact = false;
});
afterEach(() => applyUiVersion(false));

async function setup() {
  const sent: CommentDraft[] = [];
  renderWithQuery(CommentComposer, {
    id: "composer",
    targetType: "MEDIA",
    targetId: "m1",
    label: "Comment",
    submitLabel: "Publish",
    onsubmit: (draft) => {
      sent.push(draft);
      return Promise.resolve(true);
    },
  });
  const field = await screen.findByRole("textbox", { name: "Comment" });
  await focusField(field);
  return { sent, field };
}

describe("CommentComposer", () => {
  it("sends on Enter, as Messages does, and empties", async () => {
    const user = userEvent.setup();
    const { sent, field } = await setup();

    await user.type(field, "Quelle **fin**{Shift>}{Enter}{/Shift}vraiment", {
      skipClick: true,
    });
    await user.keyboard("{Enter}");

    expect(sent).toEqual([
      { text: "Quelle **fin**\nvraiment", spoilerTag: false, mentions: [] },
    ]);
    await waitFor(() => expect(fieldText(field)).toBe(""));
  });

  it("completes emoji from their :shortcode:, as Messages does", async () => {
    const user = userEvent.setup();
    const { sent, field } = await setup();

    await user.type(field, "Trop :popc", { skipClick: true });
    expect(screen.getByRole("listbox", { name: m.chat_emoji() })).toBeTruthy();
    await user.keyboard("{Enter}");
    await user.type(field, "et :fire:", { skipClick: true });
    await user.keyboard("{Enter}");

    expect(sent[0]).toMatchObject({ text: "Trop 🍿 et 🔥" });
  });

  it("masks the whole comment with /spoiler", async () => {
    const user = userEvent.setup();
    const { sent, field } = await setup();

    await user.type(field, "/spoiler Il meurt à la fin", { skipClick: true });
    await user.keyboard("{Enter}");

    expect(sent[0]).toMatchObject({
      text: "Il meurt à la fin",
      spoilerTag: true,
    });
  });

  it("sends a person picked with @ where their name ends up", async () => {
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1/participants"), () =>
        HttpResponse.json([
          {
            id: "u1",
            username: "lea",
            displayName: "Léa",
            avatarUrl: null,
            profileAccess: "PUBLIC",
          },
        ]),
      ),
    );
    const user = userEvent.setup();
    const { sent, field } = await setup();

    await user.type(field, "Merci @le", { skipClick: true });
    await user.click(await screen.findByRole("option", { name: /Léa/ }));
    await user.type(field, "!", { skipClick: true });
    await user.keyboard("{Enter}");

    expect(sent[0]).toMatchObject({
      text: "Merci @lea !",
      mentions: [{ userId: "u1", start: 6 }],
    });
  });

  it("keeps to one line in the V2, counting only near the limit", async () => {
    applyUiVersion(true);
    const user = userEvent.setup();
    const { sent, field } = await setup();
    const send = () =>
      screen.getByRole("button", { name: "Publish" }) as HTMLButtonElement;

    expect(send().disabled).toBe(true);
    await user.type(field, "Fin", { skipClick: true });
    expect(screen.queryByText("3/500")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: m.comment_mark_spoiler() }),
    );
    await user.click(send());

    expect(sent).toEqual([{ text: "Fin", spoilerTag: true, mentions: [] }]);
  });
});
