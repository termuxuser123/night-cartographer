/** Small HTML builders. Everything that comes from the report goes through `esc` or `inline`. */

const ENTITIES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** Escaped text with its `code` spans as <code>. */
export const inline = (text: string): string =>
  text
    .split("`")
    .map((part, i, all) => (i % 2 === 1 && i < all.length - 1 ? `<code>${esc(part)}</code>` : esc(part)))
    .join("");

/** The report's plain words are written for Markdown, where `<` is already an entity. */
export const fromMarkdown = (text: string): string => text.replaceAll("&lt;", "<");

/** A link out of the page, or just its label when the address is not a web address. */
export function link(label: string, url: string, className = ""): string {
  if (!/^https?:\/\//.test(url)) return esc(label);
  return `<a class="${esc(className)}" href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
}

/** 5x7 pixel letters: one byte per column, the lowest bit is the top row. */
const GLYPHS: Readonly<Record<string, string>> = {
  " ": "0000000000", "!": "00005F0000", "%": "2313086462", "'": "0008070300", ",": "0080703000", "-": "0808080808", ".": "0000606000", "/": "2010080402", ":": "0000140000", "?": "0201590906", "#": "147F147F14", "✓": "1020100804",
  0: "3E5149453E", 1: "00427F4000", 2: "7249494946", 3: "2141494D33", 4: "1814127F10", 5: "2745454539", 6: "3C4A494931", 7: "4121110907", 8: "3649494936", 9: "464949291E",
  A: "7C1211127C", B: "7F49494936", C: "3E41414122", D: "7F4141413E", E: "7F49494941", F: "7F09090901", G: "3E41415173", H: "7F0808087F", I: "00417F4100", J: "2040413F01", K: "7F08142241", L: "7F40404040", M: "7F021C027F",
  N: "7F0408107F", O: "3E4141413E", P: "7F09090906", Q: "3E4151215E", R: "7F09192946", S: "2649494932", T: "03017F0103", U: "3F4040403F", V: "1F2040201F", W: "3F4038403F", X: "6314081463", Y: "0304780403", Z: "6159494D43",
};

function glyphPath(char: string, at: number): string {
  const columns = GLYPHS[char] ?? GLYPHS["?"] ?? "";
  let path = "";
  for (let column = 0; column < 5; column++) {
    const bits = Number.parseInt(columns.slice(column * 2, column * 2 + 2), 16);
    for (let row = 0; row < 7; row++) if ((bits >> row) & 1) path += `M${at * 6 + column} ${row}h1v1h-1z`;
  }
  return path;
}

/** Text in pixel letters, `scale` CSS pixels to a dot, read out as normal text. */
export function pixelText(text: string, scale: number, className = ""): string {
  const letters = [...text.toUpperCase()];
  const width = Math.max(1, letters.length * 6 - 1);
  return `<svg class="px ${esc(className)}" role="img" aria-label="${esc(text)}" width="${width * scale}" height="${7 * scale}" viewBox="0 0 ${width} 7" shape-rendering="crispEdges"><path fill="currentColor" d="${letters.map((char, at) => glyphPath(char, at)).join("")}"/></svg>`;
}
