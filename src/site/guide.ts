/**
 * The onboarding guide as a paper sheet. It reads only the small markdown the guide itself writes
 * (headings, bullets, one table, paragraphs, `<details>`), and escapes everything else.
 */

const esc = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const bold = (text: string): string => esc(text).replaceAll(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

/** `code` spans, **bold**, and a whole line in _underscores_ as italic; a lone backtick is plain text. */
export function inline(text: string): string {
  const italic = /^_(.+)_$/.exec(text);
  if (italic?.[1] !== undefined) return `<em>${inline(italic[1])}</em>`;
  const parts = text.split("`");
  if (parts.length % 2 === 0) return bold(text);
  return parts.map((part, at) => (at % 2 === 1 ? `<code>${esc(part)}</code>` : bold(part))).join("");
}

const cells = (row: string): string[] => row.replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll(String.raw`\|`, "|"));

function table(rows: readonly string[]): string {
  const [head = [], ...body] = rows.map(cells).filter((row) => !row.every((cell) => /^-+$/.test(cell)));
  // Each cell names its column, so a narrow screen can stack a row as a card
  const line = (row: readonly string[], tag: "th" | "td"): string =>
    `<tr>${row.map((cell, at) => `<${tag}${tag === "td" ? ` data-label="${esc(head[at] ?? "")}"` : ""}>${inline(cell)}</${tag}>`).join("")}</tr>`;
  return `<table><thead>${line(head, "th")}</thead><tbody>${body.map((row) => line(row, "td")).join("")}</tbody></table>`;
}

/** Only the summary the guide writes: text, with `<code>` kept. */
const summary = (inner: string): string => `<summary>${esc(inner).replaceAll("&lt;code&gt;", "<code>").replaceAll("&lt;/code&gt;", "</code>")}</summary>`;

/** The guide's markdown as HTML blocks. */
export function guideBody(markdown: string): string {
  const out: string[] = [];
  let items: string[] = [];
  let rows: string[] = [];
  const flush = (): void => {
    if (items.length > 0) out.push(`<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`);
    if (rows.length > 0) out.push(table(rows));
    items = [];
    rows = [];
  };
  for (const raw of markdown.split("\n")) {
    const line = raw.trimEnd();
    const summed = /^<summary>(.*)<\/summary>$/.exec(line);
    if (line.startsWith("- ")) {
      if (rows.length > 0) flush();
      items.push(inline(line.slice(2)));
    } else if (line.startsWith("  ") && items.length > 0) {
      items[items.length - 1] += `<br>${inline(line.trim())}`;
    } else if (line.startsWith("|")) {
      if (items.length > 0) flush();
      rows.push(line);
    } else {
      flush();
      if (line === "") continue;
      if (line === "<details>" || line === "</details>") out.push(line);
      else if (summed?.[1] !== undefined) out.push(summary(summed[1]));
      else if (line.startsWith("## ")) out.push(`<h2>${inline(line.slice(3))}</h2>`);
      else if (line.startsWith("# ")) out.push(`<h1>${inline(line.slice(2))}</h1>`);
      else out.push(`<p>${inline(line)}</p>`);
    }
  }
  flush();
  return out.join("\n");
}

const STYLE = `
@font-face { font-family: "Courier Prime"; src: url("assets/fonts/CourierPrime-Regular.ttf"); font-weight: 400; font-display: swap; }
@font-face { font-family: "Courier Prime"; src: url("assets/fonts/CourierPrime-Bold.ttf"); font-weight: 700; font-display: swap; }
:root { --desk: #2e4a3f; --paper: #fff; --ink: #1c2541; --form: #4f7cac; --rule: #c9d7e8; --kraft: #c9a66b; --pencil: #6b7280; --font: "Courier Prime", "Courier New", monospace; }
body { margin: 0; padding: 24px 16px 48px; background: var(--desk); color: var(--ink); font: 16px/1.55 var(--font); }
.sheet { max-width: 900px; margin: 0 auto; padding: 28px 36px 36px; background: var(--paper); box-shadow: 0 1px 0 #00000040, 0 10px 24px #00000047; }
h1 { font-size: 26px; line-height: 1.2; margin: 0 0 8px; border-bottom: 3px solid var(--ink); padding-bottom: 8px; }
h2 { font-size: 19px; margin: 30px 0 6px; color: var(--form); border-bottom: 1px solid var(--rule); padding-bottom: 4px; }
ul { padding-left: 22px; } li { margin: 4px 0; }
code { background: #c9d7e873; padding: 0 3px; overflow-wrap: anywhere; font-family: inherit; }
table { border-collapse: collapse; width: 100%; font-size: 14px; table-layout: fixed; }
th, td { border: 1px solid var(--rule); padding: 4px 8px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
th { background: var(--rule); }
th:nth-child(1) { width: 22%; } th:nth-child(2) { width: 26%; } th:nth-child(3) { width: 22%; } th:nth-child(4) { width: 30%; }
td code { font-size: 13px; }
details { border: 1px solid var(--rule); border-left: 4px solid var(--kraft); margin: 8px 0; padding: 2px 12px; }
summary { cursor: pointer; font-weight: 700; padding: 4px 0; }
em { color: var(--pencil); font-size: 14px; }
.back { max-width: 900px; margin: 16px auto 0; font-size: 14px; color: #d7e3dc; }
.back a { color: inherit; }
a:focus-visible, summary:focus-visible { outline: 3px solid #ffe45c; outline-offset: 2px; }
@media (max-width: 640px) {
  .sheet { padding: 18px 16px 24px; }
  table, thead, tbody, tr, td { display: block; width: auto; }
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  tr { border: 1px solid var(--rule); border-left: 4px solid var(--kraft); margin: 8px 0; }
  td { border: 0; border-bottom: 1px dotted var(--rule); padding: 3px 8px; }
  td:last-child { border-bottom: 0; }
  td::before { content: attr(data-label) ": "; font-weight: 700; color: var(--form); }
}
`;

const titleOf = (markdown: string): string => /^# (.+)$/m.exec(markdown)?.[1] ?? "Onboarding";

/** A whole page: the guide on a paper sheet, with a way back to the report and to the plain markdown. */
export function guideHtml(markdown: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titleOf(markdown))}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="sheet">
${guideBody(markdown)}
</main>
<p class="back"><a href="index.html">Back to the morning report</a> · <a href="onboarding.md">Plain markdown</a></p>
</body>
</html>
`;
}
