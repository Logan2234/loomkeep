import type {
  ConversationDto,
  WorkThreadDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import {
  aroundMatch,
  matchingConversations,
  neighbourConversation,
  workThreadContext,
  workThreadPreview,
} from "./conversation-presentation";

const list = ["a", "b", "c"].map((id) => ({ id }) as ConversationDto);

describe("neighbourConversation", () => {
  it("moves up and down the list, and stops at its ends", () => {
    expect(neighbourConversation(list, "b", 1)).toBe("c");
    expect(neighbourConversation(list, "b", -1)).toBe("a");
    expect(neighbourConversation(list, "c", 1)).toBe(null);
  });

  it("starts from the first when none is open", () => {
    expect(neighbourConversation(list, null, 1)).toBe("a");
    expect(neighbourConversation([], null, 1)).toBe(null);
  });
});

describe("matchingConversations", () => {
  it("finds a friend by part of their name, whatever the case", () => {
    const conversations = ["Léa", "Malo", null].map(
      (displayName) =>
        ({ peer: displayName ? { displayName } : null }) as ConversationDto,
    );

    expect(matchingConversations(conversations, " mAl ")).toEqual([
      conversations[1],
    ]);
    expect(matchingConversations(conversations, " ")).toEqual(conversations);
  });
});

const thread = (over: Partial<WorkThreadDto>) =>
  ({
    seasonNumber: null,
    episodeNumber: null,
    lastComment: null,
    ...over,
  }) as WorkThreadDto;

describe("workThreadContext", () => {
  it("names a season's or an episode's discussion, not the work's own", () => {
    expect(workThreadContext(thread({ seasonNumber: 2 }))).toBe(
      `${m.common_season()} 2`,
    );
    expect(
      workThreadContext(thread({ seasonNumber: 2, episodeNumber: 5 })),
    ).toBe(m.media_episode_place({ season: 2, episode: 5 }));
    expect(workThreadContext(thread({}))).toBe(null);
  });
});

describe("workThreadPreview", () => {
  it("never shows a spoiler's text", () => {
    const preview = workThreadPreview(
      thread({ lastComment: { authorName: "Léa", mine: false, text: null } }),
    );
    expect(preview).toBe(
      m.chat_work_preview({ name: "Léa", text: m.chat_work_spoiler() }),
    );
  });

  it("says who wrote it", () => {
    expect(
      workThreadPreview(
        thread({ lastComment: { authorName: "Léa", mine: true, text: "Oui" } }),
      ),
    ).toBe(m.chat_preview_mine({ text: "Oui" }));
  });
});

describe("aroundMatch", () => {
  it("cuts a long text just before the match, whatever its case", () => {
    const cut = aroundMatch(`${"a".repeat(60)} Film du soir`, "film");

    expect(cut.before).toBe(`…${"a".repeat(39)} `);
    expect(cut.match).toBe("Film");
    expect(cut.after).toBe(" du soir");
  });

  it("leaves a text without the words whole", () => {
    expect(aroundMatch("Spoiler", "film")).toEqual({
      before: "Spoiler",
      match: null,
      after: "",
    });
  });
});
