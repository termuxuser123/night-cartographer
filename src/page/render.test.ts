import { describe, expect, it } from "vitest";
import { esc, fromMarkdown, inline, link, pixelText } from "./html.js";
import { chainHtml, deskHtml, plainLinks, postmarkDay, rowHtml, shiftText, terminalHtml } from "./render.js";
import { sectionsOf } from "./sections.js";
import { dec22, quietNight, withSummary } from "./test-report.js";

describe("HTML helpers", () => {
  it("escape what comes from the report", () => {
    expect(esc(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    expect(inline("use `a<b>` not `c")).toBe("use <code>a&lt;b&gt;</code> not c");
    expect(fromMarkdown("a &lt; b")).toBe("a < b");
  });

  it("link only to web addresses", () => {
    expect(link("PR #1", "https://github.com/o/r/pull/1", "pr")).toBe('<a class="pr" href="https://github.com/o/r/pull/1" target="_blank" rel="noopener">PR #1</a>');
    expect(link("PR <1>", "javascript:alert(1)")).toBe("PR &lt;1&gt;");
  });

  it("draw pixel text that is read out as text", () => {
    const svg = pixelText("I", 2);
    expect(svg).toContain('aria-label="I" width="10" height="14" viewBox="0 0 5 7"');
    expect(svg.match(/h1v1h-1z/g)).toHaveLength(11);
    expect(pixelText("€", 1)).toContain(pixelText("?", 1).split(' d="')[1] ?? "-");
    expect(pixelText("", 1)).toContain('viewBox="0 0 1 7"');
  });
});

describe("the desk", () => {
  const report = dec22();
  const html = deskHtml(report, sectionsOf(report));

  it("opens with the verdict, the shift, the numbers, and where to look first", () => {
    for (const text of ["A bad night.", "Shift 05:44–13:44 (8h 00m, Asia/Kolkata). Handed over 13:44.", "37 PRs to review, 5 calls for you", "22 DEC", "LOG CHAIN VERIFIED ✓ 1146", "High risk by path: database migrations.", "assets/william/frazzled-3.svg"]) {
      expect(html).toContain(text);
    }
  });

  it("has none of the mockup's sample claims", () => {
    expect(html).not.toMatch(/sample|QUALITY GATE PASSED|gate = green|it resumes|PR #14\b|06:14/i);
  });

  it("says on every slip that the agent wrote it, without a chip", () => {
    expect(html.match(/<article class="slip">/g)).toHaveLength(5);
    expect(html.match(/<div class="by">written by the agent<\/div>/g)).toHaveLength(5);
    expect(html.match(/no PR opened/g)).toHaveLength(5);
    expect(html).not.toMatch(/AI-written|class="badge/);
  });

  it("says so when the log chain is broken, and nothing when nobody checked", () => {
    expect(chainHtml({ ...report, logChain: { ok: false, lines: 3, problems: ["x"] } })).toContain("LOG CHAIN NOT VERIFIED");
    expect(chainHtml({ ...report, logChain: null })).toBe("");
  });

  it("stays whole on a night with nothing in it", () => {
    const quiet = quietNight();
    const empty = deskHtml({ ...quiet, opener: "All <calm>." }, []);
    expect(empty).toContain("Nothing needs you this morning.");
    expect(empty).toContain('All &lt;calm&gt;. <span class="by">written by the agent</span>');
    expect(empty).not.toContain('id="look-first"');
    expect(empty).not.toContain("Handed over");
    expect(shiftText(quiet)).toBe("");
    expect(terminalHtml(quiet)).toContain("<h1>night-cartographer · 1 message</h1><p>A quiet night.");
    const one = withSummary(quiet, { counts: { ...quiet.summary.counts, prs: 1, lostRuns: 1 } });
    expect(deskHtml(one, [])).toContain("<small>PR to review</small>");
  });

  it("renders a bare row, and links only the plain copies there are", () => {
    expect(rowHtml({ title: "x", badges: [], facts: [] })).toBe('<li class="row"><details><summary><span class="box" aria-hidden="true"></span><span class="t"><span>x</span></span></summary><div class="fields"></div></details></li>');
    expect(plainLinks({ report: "a.md", onboarding: null })).toBe('<a class="tool" href="a.md">Plain report</a>');
    expect(postmarkDay("2026-01-05")).toBe("5 JAN");
  });
});
