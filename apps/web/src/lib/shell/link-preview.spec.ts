import { describe, expect, it } from "vitest";
import { previewTags, shellPreview } from "./link-preview";

const preview = (path: string) =>
  shellPreview(new URL(path, "https://tracker.example.org"));

describe("shellPreview", () => {
  it("announces an invitation without leaking its token", () => {
    const invitation = preview("/register?invite=secret-token");

    expect(invitation.title).not.toBe(preview("/register").title);
    expect(invitation.url).toBe("https://tracker.example.org/register");
    expect(previewTags(invitation)).not.toContain("secret-token");
  });

  it("gives every other screen the site's own card", () => {
    expect(preview("/app/u/someone").title).toBe(preview("/login").title);
  });
});

describe("previewTags", () => {
  it("escapes what would close an attribute or open a tag", () => {
    const tags = previewTags({
      ...preview("/app"),
      title: `"Fish" & <Chips>`,
    });

    expect(tags).toContain('content="&quot;Fish&quot; &amp; &lt;Chips&gt;"');
  });
});
