import { decodeHtmlEntities, stripTags } from "./text.util";

describe("stripTags", () => {
  it("preserves the providers' cleanup of malformed tags", () => {
    expect(stripTags("  <<b>script>value</script>  ")).toBe("script>value");
  });

  it("preserves the Open Library treatment of breaks and empty tags", () => {
    expect(stripTags("first<br />second<>")).toBe("firstsecond");
  });

  it("preserves AniList line breaks without stripping empty tags", () => {
    expect(
      stripTags("first<BR/>second<>", {
        brToNewline: true,
        stripEmptyTags: false,
      }),
    ).toBe("first\nsecond<>");
  });
});

describe("decodeHtmlEntities", () => {
  it.each([
    ["L&#8217;&eacute;t&eacute;&hellip;", "L’été…"],
    ["&laquo;&nbsp;&Ccedil;a va&nbsp;&raquo;", "« Ça va »"],
    ["Q&amp;A &#x27;live&#x27; &ndash; &OElig;uvre", "Q&A 'live' – Œuvre"],
    // Read once: what was escaped twice shows as written.
    ["&amp;lt;", "&lt;"],
    [
      "AT&T; &unknown; &#0; &#x110000; &qacute;",
      "AT&T; &unknown; &#0; &#x110000; &qacute;",
    ],
  ])("reads %s", (html, text) => expect(decodeHtmlEntities(html)).toBe(text));
});
