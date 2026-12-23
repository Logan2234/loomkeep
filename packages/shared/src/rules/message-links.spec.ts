import { describe, expect, it } from "vitest";
import { messageLinks } from "./message-links";

describe("messageLinks", () => {
  it("lists each link once, in order, without the punctuation around it", () => {
    expect(
      messageLinks(
        "See https://a.test/x?y=1, (https://b.test/z). Again https://a.test/x?y=1!",
      ),
    ).toEqual(["https://a.test/x?y=1", "https://b.test/z"]);
  });

  it("finds none in plain text", () => {
    expect(messageLinks("no link here")).toEqual([]);
  });
});
