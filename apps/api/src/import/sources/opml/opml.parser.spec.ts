import { feedAddress, parseOpml } from "./opml.parser";

const opml = (body: string) =>
  `<?xml version="1.0" encoding="utf-8"?><opml version="1.0"><head><title>Subscriptions</title></head><body>${body}</body></opml>`;

describe("parseOpml", () => {
  it("reads feeds from any folder, in either attribute order or quote", () => {
    const feeds = parseOpml(
      opml(`
        <outline text="feeds">
          <outline type="rss" text="Radiolab" xmlUrl="https://feeds.example.org/radiolab"/>
          <outline xmlUrl='https://example.org/a?x=1&amp;y=2' title='Tom &amp; "Jerry" &gt; all' text='short' type='rss' />
        </outline>
        <outline text="Folder &gt; empty"></outline>`),
    );

    expect(feeds).toEqual([
      { title: "Radiolab", url: "https://feeds.example.org/radiolab" },
      {
        title: 'Tom & "Jerry" > all',
        url: "https://example.org/a?x=1&y=2",
      },
    ]);
  });

  it("keeps one line for a show in two folders", () => {
    const line = (url: string) => `<outline text="Radiolab" xmlUrl="${url}"/>`;

    expect(
      parseOpml(
        opml(
          line("http://www.example.org/radiolab/") +
            line("https://example.org/radiolab"),
        ),
      ),
    ).toHaveLength(1);
  });

  it.each([
    ["another file", "<html></html>"],
    ["no feed", opml('<outline text="Folder"/>')],
    ["entities", `<!DOCTYPE x [<!ENTITY a "b">]>${opml("")}`],
  ])("refuses %s", (_name, input) => {
    expect(() => parseOpml(input)).toThrow();
  });

  it("stays quick on a file made to be slow", () => {
    const start = performance.now();
    expect(() => parseOpml(opml('<outline text="'.repeat(200_000)))).toThrow();
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});

it("compares addresses past the scheme, www and final slash", () => {
  expect(feedAddress("http://WWW.example.org/feed/")).toBe(
    feedAddress("https://example.org/feed"),
  );
  expect(feedAddress("https://example.org/feed?auth=a")).not.toBe(
    feedAddress("https://example.org/feed?auth=b"),
  );
});
