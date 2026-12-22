import { describe, expect, it } from "vitest";
import { guideBody, guideHtml, inline } from "./guide.js";

describe("inline", () => {
  it("makes code spans and bold, and escapes everything else", () => {
    expect(inline("**Run:** `yarn <x>` & more")).toBe("<strong>Run:</strong> <code>yarn &lt;x&gt;</code> &amp; more");
    expect(inline('say "hi"')).toBe("say &quot;hi&quot;");
  });

  it("does not let a code span be bold, and leaves a lone backtick as text", () => {
    expect(inline("`**x**`")).toBe("<code>**x**</code>");
    expect(inline("a ` b **c**")).toBe("a ` b <strong>c</strong>");
  });

  it("makes a whole line in underscores italic, but not an identifier with underscores", () => {
    expect(inline("_Found by the Mapper._")).toBe("<em>Found by the Mapper.</em>");
    expect(inline("_FILE-suffixed variables and a_b")).toBe("_FILE-suffixed variables and a_b");
  });
});

describe("guideBody", () => {
  it("writes headings, paragraphs and bullets, with a second line kept in its bullet", () => {
    const html = guideBody("# Title\n\nText `a`.\n\n## 1. Run it\n\n- one (`a:1`)  \n  _by a plain check._\n- two\n");
    expect(html).toBe("<h1>Title</h1>\n<p>Text <code>a</code>.</p>\n<h2>1. Run it</h2>\n<ul><li>one (<code>a:1</code>)<br><em>by a plain check.</em></li><li>two</li></ul>");
  });

  it("writes the table with a header, without its rule row, and with an escaped pipe in a cell", () => {
    const html = guideBody("| Setting | Default |\n| --- | --- |\n| mode | a \\| b |\n| `port` | 5006 |\n\nafter");
    expect(html).toBe(
      '<table><thead><tr><th>Setting</th><th>Default</th></tr></thead><tbody><tr><td data-label="Setting">mode</td><td data-label="Default">a | b</td></tr><tr><td data-label="Setting"><code>port</code></td><td data-label="Default">5006</td></tr></tbody></table>\n<p>after</p>',
    );
  });

  it("labels every cell with its column, and a missing header cell with nothing", () => {
    expect(guideBody("| A |\n| - |\n| 1 | 2 |")).toContain('<td data-label="A">1</td><td data-label="">2</td>');
  });

  it("ends a list at a table and a table at a list", () => {
    expect(guideBody("- a\n| x |\n| - |\n- b")).toBe("<ul><li>a</li></ul>\n<table><thead><tr><th>x</th></tr></thead><tbody></tbody></table>\n<ul><li>b</li></ul>");
  });

  it("keeps the guide's details and summary, and escapes any other markup", () => {
    const html = guideBody("<details>\n<summary><code>src/a.ts</code> (2)</summary>\n\n- x <b>y</b>\n\n</details>\n<script>alert(1)</script>");
    expect(html).toContain("<details>\n<summary><code>src/a.ts</code> (2)</summary>\n<ul><li>x &lt;b&gt;y&lt;/b&gt;</li></ul>\n</details>");
    expect(html).toContain("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(guideBody("<summary><img src=x></summary>")).toBe("<summary>&lt;img src=x&gt;</summary>");
  });

  it("is empty for an empty guide", () => {
    expect(guideBody("")).toBe("");
  });
});

describe("guideHtml", () => {
  it("keeps the table inside the sheet: fixed columns that wrap anywhere, and cards on a narrow screen", () => {
    const html = guideHtml("# T\n");
    expect(html).toContain("table-layout: fixed");
    expect(html).toContain("overflow-wrap: anywhere");
    expect(html).not.toContain("display: block; overflow-x");
    expect(html).toContain("td::before { content: attr(data-label)");
  });

  it("is a page on a paper sheet, titled by its heading, with links back and to the markdown", () => {
    const html = guideHtml("# Onboarding: <your> first hour\n\nHello.\n");
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain("<title>Onboarding: &lt;your&gt; first hour</title>");
    expect(html).toContain('<main class="sheet">\n<h1>Onboarding: &lt;your&gt; first hour</h1>\n<p>Hello.</p>\n</main>');
    expect(html).toContain('<a href="index.html">Back to the morning report</a>');
    expect(html).toContain('<a href="onboarding.md">Plain markdown</a>');
    expect(html).not.toContain("<script");
  });

  it("has a default title when the markdown has no heading", () => {
    expect(guideHtml("text")).toContain("<title>Onboarding</title>");
  });
});
