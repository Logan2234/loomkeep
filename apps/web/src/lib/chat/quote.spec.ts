import type { MessageDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { quoteOf } from "./quote";

const message = (over: Partial<MessageDto> = {}): MessageDto => ({
  id: "m1",
  conversationId: "cv1",
  authorId: "lea",
  mine: false,
  text: "Qui est Adam ?",
  spoiler: false,
  edited: false,
  deleted: false,
  deletedByAdmin: false,
  reactions: [],
  myReaction: null,
  works: [],
  review: null,
  list: null,
  gone: null,
  poll: null,
  saga: null,
  pick: null,
  where: false,
  pinned: false,
  forwarded: false,
  replyTo: null,
  createdAt: "2026-10-09T21:14:00.000Z",
  updatedAt: "2026-10-09T21:14:00.000Z",
  ...over,
});

const SEVERANCE = {
  kind: "SERIES",
  title: "Severance",
  imageUrl: "https://image.tmdb.org/severance.jpg",
  href: "/app/media/series/95396",
  year: 2022,
  inLibrary: false,
} satisfies MessageDto["works"][number];

describe("quoteOf", () => {
  it("quotes the text as it is", () => {
    expect(quoteOf(message())).toEqual({
      id: "m1",
      mine: false,
      deleted: false,
      spoiler: false,
      text: "Qui est Adam ?",
      attachment: null,
      title: null,
      imageUrl: null,
    });
  });

  it("quotes nothing of a deleted message or a spoiler", () => {
    const hidden = {
      text: null,
      attachment: null,
      title: null,
      imageUrl: null,
    };

    expect(quoteOf(message({ deleted: true, text: null }))).toMatchObject({
      ...hidden,
      deleted: true,
    });
    expect(
      quoteOf(message({ spoiler: true, works: [SEVERANCE] })),
    ).toMatchObject({ ...hidden, spoiler: true });
  });

  it("names a card, a poll, a review, a list or a saga", () => {
    expect(quoteOf(message({ text: null, works: [SEVERANCE] }))).toMatchObject({
      attachment: "work",
      title: "Severance",
      imageUrl: SEVERANCE.imageUrl,
    });
    expect(
      quoteOf(
        message({
          text: null,
          poll: { question: "Quoi ce soir ?", options: [], myVote: null },
        }),
      ),
    ).toMatchObject({ attachment: "poll", title: "Quoi ce soir ?" });
    expect(quoteOf(message({ text: null, gone: "review" }))).toMatchObject({
      attachment: "review",
      title: null,
    });
    expect(quoteOf(message({ text: null, gone: "list" }))).toMatchObject({
      attachment: "list",
    });
    expect(
      quoteOf(
        message({ text: null, saga: { domain: "MEDIA", key: "TMDB:10194" } }),
      ),
    ).toMatchObject({ attachment: "saga" });
  });
});
